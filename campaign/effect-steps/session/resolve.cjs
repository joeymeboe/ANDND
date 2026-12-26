'use strict';

// Trusted owner inputs are separated from the only client input, request.
// Exploration, combat, the offline worker and the validator use this exact
// transition. Return an append and its state delta together, never a write.
module.exports = function(records,input,host) {
  const {fields,typed,integer,index,ordered}=host.inputs;
  const {owner,request}=fields(input,['owner','request'],'resolve');
  const {scope,codec,previous}=owner;
  const {actor,origin,session,authorized,spent,head}=scope;
  const refuse={status:'unavailable'};
  if (authorized!==true || origin!==head.origin || session!==head.session ||
      codec.scope.origin!==origin || request.kind!=='decision' || request.command?.actor!==actor)
    return refuse;
  const frame=host.records(codec.contract,{...codec.scope,observer:actor,at:head.digest});
  typed(frame,'Head',head);
  fields(request,['kind','command'],'resolve.request');
  const cmd=request.command;
  if (previous) {
    const r=previous.receipt;
    if (!r || !spent.includes(cmd.id) || r.revision>head.revision ||
        (r.revision===head.revision && head.digest!==r.after)) return refuse;
    return host.commit(frame,{scope,request,previous,plan:null});
  }
  if (spent.includes(cmd.id)) return {status:'hold'};
  if (cmd.at!==head.digest) return {status:'replan'};
  const {definition,roster,grant,choice,witness,registry,policies,control,targets,state}=owner;
  const digest=value=>host.digestText(JSON.stringify(ordered(value)));
  if (digest(state)!==head.digest) return {status:'hold'};
  const {action,turn,occurrence}=control;
  typed(frame,'Command',cmd);
  if (cmd.offer!==action.id || roster.actor!==actor || action.at!==head.digest ||
      action.actor!==actor || turn.actor!==actor || turn.id!==action.id) return refuse;
  if (cmd.reply==='cancel') return {status:'cancelled'};
  if (!['select','confirm'].includes(cmd.reply) || cmd.options.length!==3 ||
      cmd.options[0]!==definition.id || integer(turn.remaining,'resolve.turn',0)===0) return refuse;
  const binding=host.learned(frame,{head,definition,roster,grant,choice,witness,registry});
  if (binding.status!=='bound') return refuse;
  const selected=index(targets,'resolve.targets').get(cmd.options[2]);
  if (!selected || selected.eligible!==true) return refuse;
  const {id,type,eligible,measurement}=selected;
  const pool=index(state.pools,'resolve.pools',p=>p.effect.subject).get(id) || null;
  const balance=index(state.accounts,'resolve.accounts').get(definition.currency);
  const account=index(roster.accounts,'resolve.roster').get(definition.currency);
  if (!balance || !account || balance.owner!==actor || account.remaining!==balance.remaining.atoms ||
      account.unit!==balance.remaining.unit || state.actions!==turn.remaining) return {status:'hold'};
  const target={id,type,eligible};
  const remote=id!==actor;
  const world=remote ? {contract:codec.contract,scope:{...codec.scope,observer:actor,at:head.digest},measurement} : null;
  const query={actor,at:cmd.at,target:id,definition:definition.id,choice:cmd.options[1],
    id:cmd.id,decision:'replace',kind:'confirm'};
  const event={...occurrence,source:actor,subject:id,cause:cmd.id,status:'proposed'};
  const use={definition,policies,roster,grant,action,query,event,target,world,pool,previous:null};
  const priced=host.protect(frame,cmd.reply==='select' ? {...use,query:{...query,kind:'quote'}} : use);
  if (cmd.reply==='select') {
    if (priced.status!=='quoted') return priced;
    return {...priced,request:{kind:'decision',command:{...cmd,reply:'confirm'}}};
  }
  if (priced.status!=='conditional') return priced;
  const source=roster.grants.find(g=>g.id===grant).record;
  const proofs=remote ? [witness,measurement.sight.witness] : [witness];
  const cost={unit:definition.priceUnit,atoms:priced.price};
  const benefit={unit:definition.unit,atoms:priced.benefit};
  const name=tag=>tag+'.'+cmd.id;
  const debit={...event,id:name('debit'),subject:actor,kind:turn.milestone,
    priority:integer(event.priority+1,'resolve.priority'),status:'committed'};
  const change=(key,operation,sourceEvent,values)=>({id:name(key),operation,authority:'rules',
    witness:witness.id,subject:sourceEvent.subject,event:sourceEvent.id,
    ...Object.fromEntries([['arguments',values]])});
  const measure=value=>[{kind:'measure',value}];
  const changes=[change('charge',turn.debit,debit,measure(cost)),change('action',turn.spend,debit,[]),
    change('grant',turn.apply,event,measure(benefit))];
  const line={id:name('payment'),payer:actor,resource:definition.currency,
    amount:cost,milestone:definition.timing,stage:'paid'};
  const tx={id:name('transaction'),base:head,request,grant,cause:event.cause,witnesses:proofs.map(w=>w.id),
    events:[debit,{...event,status:'committed'}],samples:[],changes,payments:[{...line,change:changes[0].id}]};
  const permit={grant:source,command:cmd.id,at:head.digest,cause:event.cause,allowed:true,
    offer:action.id,reply:cmd.reply,options:cmd.options,changes,samples:[]};
  const next={...state,actions:state.actions-1,
    accounts:state.accounts.map(row=>row!==balance ? row :
      {...row,remaining:{...row.remaining,atoms:priced.remaining}}),
    pools:pool ? state.pools.map(row=>row===pool ? priced.pool : row) : [...state.pools,priced.pool]};
  const after=digest(next);
  const plan={transaction:tx,after,permit,proofs,phases:[event.phase],settlements:[{...line,operation:turn.debit}]};
  const result=host.settle(frame,{use,session:{scope,request,previous:null,plan},action:turn,
    after:null,expiry:null,health:null});
  if (result.status!=='conditional') return refuse;
  return {...result,next};
};
