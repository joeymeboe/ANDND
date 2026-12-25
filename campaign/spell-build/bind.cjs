'use strict';
// Trusted desktop registration. An ID in the book never creates a handler.
// A reader supplies its reviewed subset and (where necessary) its existing
// private decision lookups. Never pass a phone request as the selection.
const {entries}=require('./routes.cjs');
const {definitions,buildTemplate}=require('./templates.cjs');
const Support=require('../spell-support.cjs');
const edition='6d41e6897a3c92b87ca28814f474dbaa4b77927757e1885e8fa2b22e1dc73a8f';
const bindings=new Map(entries.map(r=>[r.id,r]));
const templates=new Map();
const families=new Map();
const native=new Set(Support.ids);
const shared=Object.freeze({
  house:()=>require('../dm-spell-local.cjs'),
  local:()=>require('../spell-rulings/local.cjs'),
  utility:()=>require('../spell-rulings/utility.cjs'),
  identity:()=>require('../spell-rulings/identity.cjs'),
  influence:()=>require('../spell-rulings/influence.cjs'),
  'upper-influence':()=>require('../spell-rulings/upper-influence.cjs'),
  'form-choices':()=>require('../spell-rulings/form-choices.cjs')
});
function check(ok,id,why){
  if(!ok)throw Error('Spell registration '+id+' — '+why);
}
for(const d of definitions){
  check(!templates.has(d.id)&&!native.has(d.id),d.id,'duplicate template');
  templates.set(d.id,d);
  // A new standard template needs no placeholder file. New local-effect
  // protocols still require an explicit private decision contract in routes.
  if(!bindings.has(d.id))bindings.set(d.id,{id:d.id,level:d.level,adapter:'standard',decision:null});
}
for(const id of native)check(!bindings.has(id),id,'duplicate support adapter');
const ids=Object.freeze([...bindings.keys(),...native]);

// Bind only the reviewed rows from the statically imported family. The
// compiler may serialize those rows but a reader cannot substitute its own.
function familyDefinition(rule){
  const m=rule.load();
  if(!families.has(m)){
    const rows=new Map();
    for(const d of m.definitions){
      const approved=bindings.get(d.id);
      check(approved?.adapter==='pilot'&&approved.load()===m&&approved.level===d.level&&
        !templates.has(d.id)&&!rows.has(d.id)&&typeof d.template==='string'&&d.template.length&&
        typeof m.build==='function',d.id,'unexpected family definition');
      rows.set(d.id,d);
    }
    families.set(m,rows);
  }
  const definition=families.get(m).get(rule.id);
  check(definition,rule.id,'missing family definition');
  return definition;
}
function describe(row){
  const {id,level}=row,rule=bindings.get(id);
  const definition=rule?.adapter==='pilot'?familyDefinition(rule):templates.get(id);
  if(!rule)return native.has(id)?{route:'native',adapter:'support',decision:false}:
    {route:'held',reason:'No reviewed adapter in the shared casting engine'};
  const {adapter,decision}=rule;
  check(level===rule.level&&(!definition||definition.level===level),id,'level mismatch');
  return {route:definition?'template':'custom',adapter,
    decision:decision??(adapter==='dialogue'||adapter==='contingency'),
    ...(definition?{definition}:{})};
}
function materialize(row,config){
  const {id,level}=row,rule=bindings.get(id);
  const {adapter,definition,route}=describe(row);
  if(route==='native')return null; // The original support fallback owns these.
  check(rule,id,'held');
  const m=adapter==='pilot'?rule.load():definition?buildTemplate(definition):rule.load();
  check(adapter==='pilot'||m.id===id&&(m.level===undefined||m.level===level),id,'implementation mismatch');
  let h;
  if(adapter==='direct'&&definition?.template==='measured-area'&&config?.lookup){
    check(typeof config.lookup==='function',id,'invalid area lookup');
    h=m.handler(config.lookup,config.variant);
  }else if(['direct','counter','standard'].includes(adapter))h=m;
  else if(adapter==='long-effect'){
    h=require('../spell-engine/long-effects.cjs').longEffect(m,{reviewedForm:config?.reviewedForm,creationFor:config?.creationFor});
  }else{
    // Capture the lookup, never the current offer. The engine will query
    // the current scene again for confirmation, a counter or replay.
    const lookup=config?.lookup;
    check(typeof lookup==='function',id,'private lookup required');
    if(adapter==='pilot')h=m.build(definition,lookup);
    else if(adapter==='lookup')h=m.handler(lookup,config.variant);
    else if(adapter==='dialogue')h=require('../spell-engine/dialogue.cjs').dialogue(m,lookup);
    else if(adapter==='contingency')h=require('../spell-engine/contingency.cjs').contingency(m,lookup);
    else{
      check(Object.hasOwn(shared,adapter),id,'unknown adapter');
      h=shared[adapter]().handler(id,lookup);
    }
  }
  const kind=rule.decision!==null?'local-effect':['standard','counter'].includes(adapter)?undefined:adapter;
  check(h?.id===id&&h.level===level&&h.kind===kind&&typeof h.spec==='function',id,'handler contract');
  return h;
}
function bind(library,selection,options=new Map()){
  check(library?.edition===edition&&Array.isArray(selection)&&new Set(selection).size===selection.length&&
    options instanceof Map&&[...options.keys()].every(k=>selection.includes(k)),'catalog','invalid reader selection');
  const handlers=[];
  for(const id of selection){
    const row=library.lookup(id);
    check(row&&id===row.id,id,'expected a canonical ID');
    const h=materialize(row,options.get(id));
    if(h)handlers.push(h);
  }
  return Object.freeze(handlers);
}
module.exports=Object.freeze({ids,edition,describe,bind});
