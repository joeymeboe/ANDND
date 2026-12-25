'use strict';
// Development tool. Read the checked 2014 edition, never any game state.
// Runtime readers use bind.cjs directly, not this tooling or its output.
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {createHash}=require('node:crypto');
const {open}=require('../spell-library.cjs');
const {edition,describe,bind,ids}=require('./bind.cjs');
const {describeWorld,hooksFor}=require('./world.cjs');
const {create}=require('../spell-decision.cjs');
const {handlers:standard}=require('../spell-engine/handlers.cjs');
const sha=value=>createHash('sha256').update(value).digest('hex');
function check(ok,why){if(!ok)throw Error('Spell compiler — '+why)}
const pins={
  options:'589e66b698b0d3ef5fcd4e01ebdcfce7f1dacf25396d1d071e46b9665a2fe566',
  modes:'e5400715789695348b5a44ab752ffcda2b49eb3eb88b2718e8381cd39710e5a9',
  parameters:'ffad59005e50dd4ab7583c02ada31e56a8a000e68ed7302b3a98102cf4f198a2',
  grants:'b12bce505b5f547cdfa044bd424e5e85693c07aa1cdb22f68ca7255d3c0954bd'
};
const read=key=>readFileSync(join(__dirname,'..','dm-spell-'+key+'.json'));
function catalog(){
  const library=open(read('sources'),{expected:edition,aliases:JSON.parse(read('aliases'))});
  const known=new Set(library.entries.map(row=>row.id));
  for(const id of ids)check(known.has(id),'orphan binding '+id);
  const data={};
  for(const [key,pin] of Object.entries(pins)){
    const raw=read(key);
    check(sha(raw)===pin,'changed input '+key);
    const file=JSON.parse(raw);
    check(file.baseSha256===library.hash,'wrong edition '+key);
    if(key==='grants'){
      // Only pointers to possible grant paths. Eligibility, timing, payment
      // and actual rank remain entirely with the existing character reader.
      const links=new Map([...known].map(id=>[id,[]]));
      for(const g of file.groups)g.routes.forEach((route,i)=>{
        for(const id of route.spells){
          check(known.has(id),'grant without canonical row '+id);
          links.get(id).push([g.id,i]);
        }
      });
      data[key]=links;
    }else{
      const index=new Map();
      for(const {id,...details} of file.rows){
        check(known.has(id)&&!index.has(id),'bad '+key+' join '+id);
        index.set(id,details);
      }
      check(key==='parameters'||index.size===known.size,'incomplete '+key);
      data[key]=index;
    }
  }
  return {library,...data};
}

// Drafts are for a human to review. Source tags can identify a likely
// family but cannot establish targets, riders or the result of a save.
function draft(row,options,params){
  const dice=options.characterDice?.[0]?.[1]?.match(/^1d(\d+)$/);
  let family='special';
  if(row.attack?.includes('R'))family='ranged-attack';
  else if(row.attack?.includes('M'))family='melee-attack';
  else if(row.saves?.length&&row.damageTypes?.length)family=row.level?'save-damage':'save-cantrip';
  else if(row.saves?.length)family='save-condition';
  else if(row.tags.includes('concentration')||row.duration[0][0]==='timed')family='timed';
  const fields={family,range:row.range,components:row.components.join('')};
  if(dice&&options.characterDice.length===1)fields.sides=Number(dice[1]);
  if(row.damageTypes?.length===1)fields.type=row.damageTypes[0];
  if(row.saves?.length===1)fields.ability=row.saves[0].slice(0,3);
  if(params?.subject)fields.subject=params.subject;
  return fields;
}
function compile(){
  const {library,grants,parameters,modes,options}=catalog();
  const needs=new Set();
  const records=library.entries.map(row=>{
    const {id,level}=row,route=describe(row),world=describeWorld(row);
    for(const key of ['needs','unresolved']){
      const a=world[key];
      check(Array.isArray(a)&&a.every((v,i)=>typeof v==='string'&&v.length&&(i===0||a[i-1]<v)),
        'invalid world '+key+' for '+id);
    }
    for(const need of world.needs)needs.add(need);
    const opts=options.get(id),params=parameters.get(id);
    return {id,level,...route,world,book:row,options:opts,modes:modes.get(id),
      parameters:params??null,grantRefs:grants.get(id),
      ...(route.route==='held'?{draft:draft(row,opts,params)}:{})};
  });
  const hooks=Object.fromEntries([...needs].sort().map(need=>[need,hooksFor(need)]));
  return {library,records,hooks,inputs:{...pins,book:library.hash}};
}

// Use the same registration and spec validators as the desktop engine.
// This pass cannot fabricate a scene/offer, advance a turn or consume a slot.
function register({library,records}){
  function closed(){throw Error('Catalog compile attempted to access a private scene')}
  const selected=records.filter(r=>r.route!=='held');
  const choices=new Map(selected.filter(r=>r.decision).map(r=>[r.id,{lookup:closed}]));
  const handlers=bind(library,selected.map(r=>r.id),choices);
  create(library,closed,handlers);
  const byId=new Map(handlers.map(h=>[h.id,h]));
  const resolve=standard(library,handlers.filter(h=>!h.kind&&h.id!=='counterspell'));
  let specs=0;
  for(const r of selected){
    const {id,book:row,adapter}=r;
    if(!['standard','counter','support'].includes(adapter))continue;
    // A synthetic grant here is only a set of numbers to check the
    // descriptor, and never reaches the quote or payment path.
    const grant={id,rank:row.level,attack:5,dc:13};
    try{
      const effect=adapter==='counter'?byId.get(id).spec(grant):resolve(row,grant,{characterLevel:1});
      check(effect?.target?.kind,'missing target '+id);
      specs++;
    }catch(e){throw Error('Base descriptor '+id+' — '+e.message,{cause:e})}
  }
  return {registered:handlers.length,native:selected.length-handlers.length,
    baseDescriptors:specs,privateScenes:0,gameplayCasts:0};
}
module.exports=Object.freeze({catalog,compile,register,sha});
