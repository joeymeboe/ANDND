// Public choices for the isolated spell session. Call with a trusted set of
// reviewed aim options, with the target names that this actor can already see.
// Funding and visibility are checked again at confirmation by the session.
'use strict';
const {funding}=require('./spell-access.cjs');
const {describe}=require('./spell-preview.cjs');
function check(value){if(!value)throw Error('Missing public spell information.')}
function named(names,key){
  check(Object.hasOwn(names,key)&&typeof names[key]==='string'&&names[key].trim());
  return names[key];
}
const time=seconds=>[seconds>=60?Math.floor(seconds/60)+'m':'',seconds%60?seconds%60+'s':''].filter(Boolean).join(' ');
// Only the type of an offered cure is public. A source, condition ID, item
// binding or other unobserved information must never be used as its label.
const cures=Object.freeze({
  exhaustion:'Reduce exhaustion by 1',charmed:'End charm',petrified:'End petrification',
  curse:'Remove curse','ability-loss':'Restore ability score','maximum-hp-loss':'Restore HP maximum',
  disease:'Cure disease',blinded:'End blindness',deafened:'End deafness',
  paralyzed:'End paralysis',poisoned:'End poisoning'
});
function payment(p,a,features,debit){
  const source=a.provider==='class'?'':named(features,a.provider)+' · ';
  if(a.mode==='ritual')return source+'Ritual · No slot · '+time(a.seconds);
  if(a.mode==='cantrip')return source+'Cantrip';
  if(debit.feature){
    const {ki,remaining,daily,pact}=debit.feature;
    const costs=[];
    if(ki){
      check(Number.isSafeInteger(ki)&&ki>0&&Number.isSafeInteger(remaining)&&remaining>=ki);
      costs.push(ki+' ki ('+remaining+' left)');
    }
    if(pact){
      check(a.pool==='pact'&&debit.units===1&&debit.before===p.pools.pact.remaining&&debit.after===debit.before-1);
      costs.push('Pact slot '+a.rank+' ('+debit.before+' left)');
    }
    if(daily)costs.push('1 use per long rest');
    return source+(costs.join(' + ')||'At will');
  }
  if(debit.award){
    const {units,before,after}=debit.award;
    if(!units)return source+'At will';
    check(before>=units&&after===before-units);
    return source+units+(units===1?' charge':' charges')+' · '+before+' left';
  }
  if(a.mode==='use'&&a.pool===null&&a.provider.startsWith('staff-'))return source+'At will';
  const pool=p.pools[a.pool];
  check(debit.units>0&&pool.remaining===debit.before&&debit.after===pool.remaining-debit.units&&debit.after>=0);
  const left=' · '+pool.remaining+' left';
  if(a.pool.startsWith('item-'))return source+debit.units+(debit.units===1?' charge':' charges')+left;
  check(pool.rank===a.rank);
  if(a.mode==='slot')return source+(a.pool==='pact'?'Pact slot ':'Slot ')+a.rank+left;
  check(a.mode==='use'&&pool.spell===a.id);
  return named(features,a.provider)+' · Level '+a.rank+left;
}
function materials(p,approval,items){
  if(approval===null)return '';
  const lines=Array.isArray(approval)?approval:[{id:approval,quantity:1}];
  check(lines.length&&new Set(lines.map(r=>r.id)).size===lines.length);
  return lines.map(r=>{
    const item=p.components.items.find(i=>i.id===r.id);
    check(item&&item.owner===p.actor&&Number.isSafeInteger(r.quantity)&&r.quantity>0&&
      item.quantity>=r.quantity&&Number.isSafeInteger(item.copper)&&item.copper>=0&&
      (!Object.hasOwn(r,'copper')||r.copper===item.copper));
    const cost=item.copper*r.quantity;
    check(Number.isSafeInteger(cost));
    return 'Consumes '+r.quantity+' × '+named(items,item.type)+(cost?' ('+cost/100+' gp)':'');
  }).join(' · ');
}
function options({library,plans,features={},items={},inventory}){
  // A second entry for the same plan is the same decision. A different
  // target order, funding route, rank or variant is a distinct decision.
  function candidates(s){
    const actor=s.turn.active,p=s.casters[actor],rows=new Map(),routes=new Map();
    for(const {id,targets,target,point,condition,boost,decision,variant,ready,rank:chosenRank} of plans(s)){
      check(typeof target==='string'&&target.trim()&&Array.isArray(targets));
      if(!routes.has(id))routes.set(id,inventory?.routes?inventory.routes(s,id):
        [...funding(p,id),...(inventory?.offers?.(s,id)??[])]);
      // Only a witnessed label can distinguish private targeting decisions.
      // Neither a host intent ID nor a readied trigger key is a label.
      if(variant!==undefined)check(typeof variant==='string'&&variant.trim());
      const label=variant===undefined?target:target+' · '+variant;
      for(const {provider,rank,mode} of routes.get(id)){
        if(chosenRank!==undefined&&chosenRank!==rank)continue;
        const choice={schema:1,actor,revision:s.revision,id,targets:[...targets],provider,rank,mode,trigger:null};
        if(point!==undefined)choice.point=structuredClone(point);
        if(condition!==undefined)choice.condition=condition;
        if(boost!==undefined)choice.boost=boost;
        if(decision!==undefined)choice.decision=structuredClone(decision);
        if(ready!==undefined)choice.ready=ready;
        const key=JSON.stringify(choice);
        check(!rows.has(key)||rows.get(key).target===label);
        rows.set(key,{choice,target:label});
      }
    }
    return [...rows.values()];
  }
  function present(s,plan,target){
    const {approval:a,parameters:effect,debit}=plan;
    const p=s.casters[a.actor],row=library.lookup(a.id);
    check(debit.pool===a.pool&&plan.rank===a.rank);
    // Conditional immunities and hidden defenses never enter the preview.
    const estimate=describe({...effect,id:a.id})||
      (a.healing&&'Heal '+a.healing.min+'–'+a.healing.max+' HP');
    return [row.name,target,a.ready&&'Ready · Spend now, release as a reaction',a.condition&&named(cures,a.conditionKind),payment(p,a,features,debit),a.seconds&&a.mode!=='ritual'&&time(a.seconds),
      debit.when==='completion'&&debit.units&&'Paid at completion',
      a.boost&&'Extra '+a.boost,materials(p,a.material,items),estimate,
      a.replace!==null&&'Ends current concentration'].filter(Boolean).join(' · ');
  }
  return {candidates,present};
}
module.exports={options};
