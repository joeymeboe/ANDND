// Immediate changes share the session's grant, currency, action and receipts.
// The public view never exposes its proof, a payment plan or a draw.
function pricedActions(s,members,world) {
  'use strict';
  const k=s.actor;
  if(s.pending||s.ended||!s.hp[k]||!s.psi[k]||(s.turn&&!s.turn.actions))return [];
  const out=[];
  for(const d of Terms74.priced){
    const ctx=Grant74.context(s,members,world,d);
    if(!ctx)continue;
    const {head,actor}=ctx.owner.scope;
    const {registry,roster,choice,grant,witness,codec,targets}=ctx.owner;
    const frame=Core74.records(codec.contract,codec.scope);
    const binding=Core74.learned(frame,{head,registry,definition:d,roster,choice,grant,witness});
    if(binding.status!=='bound')continue;
    const account=roster.accounts[0];
    const costs=d.tiers.filter(t=>t.level<=roster.level&&t.cost<=account.limit&&
       t.cost<=account.remaining&&account.remaining<=account.total);
    const allowed=targets.filter(t=>{
      if(t.id===actor)return d.touch;
      const proof=Core74.measure(frame,{actor,target:t.id,measurement:t.measurement,
        reach:{unit:'space.foot',atoms:d.reach},metric:'axial',requireLine:true});
      return proof.shown.status==='eligible';
    });
    if(costs.length&&allowed.length)out.push({ctx,allowed,costs,view:{
      id:d.id,label:d.label,kind:d.kind,touch:d.touch,reach:d.reach,die:d.die,
      prices:costs.map(t=>t.cost),targets:allowed.map(t=>t.id==='creature.enemy'?'enemy':t.id.slice(6))
    }});
  }
  return out;
}

// A plan is minted only by the current reducer, after re-reading the sheet
// and resolving the outcome on a private copy. The replica reconstructs it
// independently before passing it to the same append and prefix checks.
function pricedAppend(option,tier,subject,rolls,amount,after) {
  'use strict';
  const {mark}=Grant74;
  const {owner,select}=option.ctx;
  const {scope,witness,roster,definition:d,control,codec,state}=owner;
  const {head,actor}=scope, record=roster.grants[0].record;
  const command={id:select.id,actor,at:head.digest,offer:select.offer,reply:'confirm',
    options:[d.id,tier.id,subject.id]};
  const request={kind:'decision',command};
  if(!option.costs.includes(tier)||!option.allowed.includes(subject)||rolls.length!==tier.cost||
     !rolls.every(v=>Number.isSafeInteger(v)&&v>=1&&v<=d.die)||!Number.isSafeInteger(amount)||amount<0||
     mark(state)!==command.at||state.actions<1||scope.spent.includes(command.id))throw Error('Stale action');
  const name=key=>key+'.'+command.id;
  const e={...control.occurrence,source:actor,subject:subject.id,kind:d.operation,
    cause:command.id,status:'committed'};
  const cost={...e,id:name('cost'),kind:control.turn.milestone,subject:actor,priority:e.priority+1};
  const proofs=[witness];
  if(subject.id!==actor)proofs.push(subject.measurement.sight.witness);
  const sample=(atoms,i)=>{
    const id=name('roll.d'+i),result={kind:'measure',value:{unit:'roll.point',atoms}};
    return {id,request:name('draw.d'+i),issuer:'session.roll',result,proof:mark({head,command,id,result})};
  };
  const samples=rolls.map(sample);
  const change=(id,operation,event,value)=>({id:name(id),operation,event:event.id,
    witness:witness.id,authority:'rules',subject:event.subject,arguments:value?[{kind:'measure',value}]:[]});
  const line={id:name('payment'),payer:actor,resource:d.currency,amount:{atoms:tier.cost,unit:d.priceUnit},
    milestone:d.timing,stage:'paid'};
  const changes=[change('charge',control.turn.debit,cost,line.amount),change('action',control.turn.spend,cost),
    change('result',d.operation,e,{atoms:amount,unit:d.unit})];
  const transaction={id:name('transaction'),base:head,request,grant:record.id,cause:command.id,
    witnesses:proofs.map(p=>p.id),events:[cost,e],samples,changes,payments:[{...line,change:changes[0].id}]};
  const permit={grant:record,command:command.id,at:command.at,cause:command.id,allowed:true,
    offer:command.offer,reply:command.reply,options:command.options,changes,samples};
  const next={...state,actions:state.actions-1,outcome:after,accounts:state.accounts.map(row=>
    ({...row,remaining:{...row.remaining,atoms:row.remaining.atoms-tier.cost}}))};
  const plan={transaction,after:mark(next),permit,proofs,phases:[e.phase],
    settlements:[{...line,operation:control.turn.debit}]};
  const prepared={scope,previous:null,plan,next};
  const result=Core74.appendPrepared(Core74.records(codec.contract,codec.scope),{owner:prepared,request});
  if(result.status!=='conditional')throw Error('Unable to record this action');
  const {receipt,outbox}=result.append;
  return {owner:prepared,row:{transaction,receipt,outbox},remaining:next.accounts[0].remaining.atoms};
}
