'use strict';

// The registry and installed capabilities are supplied by the checked authoring
// host. The author can select listed policies and fill the blank, never sign it.
module.exports = function(records,input,host) {
  const {fields,index,integer,requireValue,ordered,list}=host.inputs;
  const {registry,pack,capabilities,operation,rows}=fields(input,
    ['registry','pack','capabilities','operation','rows'],'author');
  const {catalog,package:ruleData,sources}=registry;
  const rules=ruleData.rules;
  const group=index(catalog.packs,'author.pack').get(pack);
  requireValue(group,'author.pack.unknown');
  const keys=['definition','resource','unit','atoms','pick','operation','predicate','grant',
    'trigger','milestone','conflict','expiry'];
  const schema={definition:group.members,resource:rules.resources.map(r=>r.id),unit:rules.units,
    atoms:'positive integer',pick:catalog.choices.map(o=>o.id),operation:catalog.actions.map(o=>o.id),
    predicate:catalog.expressions.map(o=>o.id),grant:catalog.grants,trigger:catalog.triggers,
    milestone:catalog.milestones,conflict:catalog.conflicts,expiry:catalog.expiries};
  if (operation==='schema') return {schema,blank:Object.fromEntries(keys.map(k=>[k,null]))};
  requireValue(operation==='compile','author.operation');
  const lookup=(table,id,where)=>{
    const result=table.find(x=>x.id===id);
    requireValue(result,where+'.unknown');
    return result;
  };
  const available=new Set(list(capabilities,'author.capabilities'));
  const definitions=list(rows,'author.rows').map((row,n)=>{
    const where='row.'+n;
    fields(row,keys,where);
    const source=sources.find(s=>s.definition===row.definition);
    requireValue(source && group.members.includes(row.definition),where+'.source');
    const pool=lookup(rules.resources,row.resource,where+'.resource');
    const fact=lookup(rules.facts,pool.fact,where+'.fact');
    requireValue(fact.sort.shape==='measure' && fact.sort.domain===row.unit,where+'.unit.expected.'+fact.sort.domain);
    const read=lookup(catalog.reads,pool.fact,where+'.read');
    const action=lookup(catalog.actions,row.operation,where+'.operation');
    const choice=lookup(catalog.choices,row.pick,where+'.pick');
    const requires=Array.from(new Set([read.capability,action.capability])).sort();
    for (const k of requires) requireValue(available.has(k),where+'.requires.'+k);
    const amount={unit:row.unit,atoms:integer(row.atoms,where+'.atoms',1)};
    return {id:source.definition,revision:source.revision,clause:source.id,grantType:row.grant,
      trigger:row.trigger,conflict:row.conflict,expiry:row.expiry,requires,
      predicate:'term.enough',selector:'term.receiver',nodes:[
        {id:'term.cost',kind:'literal',sort:fact.sort,value:{kind:'measure',value:amount}},
        {id:'term.balance',kind:'read',sort:fact.sort,fact:fact.id},
        {id:'term.enough',kind:'operation',operation:row.predicate,sort:{shape:'flag',domain:'type.boolean'},
          inputs:['term.balance','term.cost']},
        {id:'term.receiver',kind:'pick',sort:choice.sort,option:choice.id}],
      prices:[{id:'price.draw',resource:pool.id,quantity:'term.cost',milestone:row.milestone,condition:'term.enough'}],
      changes:[{operation:action.id,subject:'term.receiver',authority:action.authority,
        ...Object.fromEntries([['arguments',['term.cost']]]),condition:'term.enough'}]};
  });
  const pin=data=>host.digestText(JSON.stringify(ordered(data)));
  const pins={source:pin(sources),registry:pin(catalog),rules:pin(ruleData)};
  return host.compiler(records,{id:pack,v:group.v,pins,definitions},
    {rules:host.rules,digestText:host.digestText,registry});
};
