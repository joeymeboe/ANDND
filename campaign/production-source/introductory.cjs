'use strict';
// Private rehearsal only. Actor traits and evidence come from an independent
// host. The reader cannot provision a qualification, a roll, or a geometry.
const {Area:A,AreaPlay:P,AreaStore:S,DMRules:R,Characters:C,Square:B}=require('../game-runtime.cjs');
const {boundaries}=require('./introductory-boundaries.cjs');
const {compile}=require('./placement.cjs');
const {check,fields,plain,integer,key,digest}=require('../rules-expansion/record.cjs');
const sha=x=>digest(A.canonical(x));
const unique=xs=>check(xs.length===new Set(xs).size);
const same=(a,b)=>check(A.canonical(a)===A.canonical(b));
const index=rows=>{unique(rows.map(x=>x.id));return new Map(rows.map(x=>[x.id,x]));};
const requireAt=(row,at)=>{check(row&&row.place===at);return row};
function prepare(input,marks,stamp,raw,approved,extension,seal){
  check(digest(raw)===approved);
  const d=A.parse(raw);
  const registry=compile(input,marks,stamp);
  const {review}=input,area=A.read(input.staged);
  const remote=boundaries(d,review,extension,seal);
  check(A.parse(extension).parent===approved);
  check(d.format===1&&d.authority==='disposable-review-only'&&d.area===area.digest&&d.revision===review.revision);
  const people=d.actors,rule=d.rules;
  const objects=index(d.objects),actions=index(d.actions),readers=index(d.events),secrets=index(d.secrets);
  const events=index(review.events),cases=index(review.cases),places=index(review.places);
  const assigned=new Map();
  const assign=(kind,place,id,definition)=>{
    const h=registry.owner(kind,place,id);
    check(!assigned.has(h));
    assigned.set(h,definition);
  };
  for(const [kind,rows] of [['objects',d.objects],['secrets',d.secrets],['cases',d.actions],['events',d.events],['items',d.items]]){
    for(const row of rows)assign(kind,row.place,row.id,row);
  }
  same([...people.members].sort(),area.people.map(x=>x.id).sort());
  for(const member of people.members){
    const response=people.responses.find(x=>x.id===member);
    const known=area.facts.filter(f=>f.knows.includes(member)).map(f=>f.id).sort();
    same(known,response.known);
    const e=events.get(response.event);
    check(e.person===member&&known.includes(e.fact)&&!known.includes(people.origin));
    assign('people',people.initial,member,response);
  }
  assign('roles',people.initial,people.entryRole,people);
  assign('roles',people.waiting,people.waitRole,actions.get(people.wait));
  const endpoint=cases.get(rule.encounter);
  check(actions.get(endpoint.id).method==='remote'&&endpoint.place===area.encounter.at);
  assign('encounters',endpoint.place,area.encounter.map.encounter.template,endpoint);
  same([...index(d.places).keys()].sort(),[...places.keys()].sort());
  for(const row of d.events){
    const e=events.get(row.id);
    check((e.at||area.people.find(x=>x.id===e.person).at)===row.place);
    if(row.category==='inspect'){
      for(const id of [row.target,...row.additional])requireAt(objects.get(id),row.place);
    }else if(row.category==='case'){
      check(cases.get(row.target)?.fact===e.fact&&row.target===e.id);
    }else if(row.category==='speaker'){
      check(row.target===e.person);
    }else if(row.category==='fixture'){
      check(row.target===rule.chest&&row.place===rule.inside);
    }else check(row.category==='local'&&row.target===null);
  }
  for(const o of d.objects){
    if(o.kind==='collection'){
      check(actions.get(o.condition)?.method==='exit'&&cases.get(o.condition).place===o.place);
      check(o.units===null||integer(o.units,1,100));
    }
  }
  for(const secret of d.secrets){
    if(secret.scope==='author-only'){
      check(secret.id===people.origin&&secret.procedure===null&&secret.place===people.initial);
      check(!area.facts.some(f=>f.id===secret.id)&&![...cases.values()].some(c=>c.fact===secret.id));
    }else{
      const c=cases.get(secret.procedure);
      check(secret.scope==='actor'&&c?.fact===secret.id&&c.place===secret.place);
    }
  }
  check(assigned.size===registry.catalog.rows.length&&[...assigned.values()].every(Boolean));
  check(area.routes.some(r=>r.id===rule.houseExit&&r.from===rule.boundary&&r.to===people.waiting));
  check(area.routes.some(r=>r.id===rule.concealedRoute&&r.needs.includes(cases.get(rule.doorCase).fact)));
  check(rule.unit==='lb'&&integer(rule.limit,1,10000)&&integer(rule.studyMinutes,1,1440));
  const signature=sha([approved,registry.catalog.scope,area.digest,remote.basis]);
  const summary={places:places.size,assignments:assigned.size,roles:2,speakers:people.members.length,
    objects:objects.size,removableCollections:d.objects.filter(o=>o.kind==='collection').length,
    procedures:actions.size,readerEvents:readers.size,items:d.items.length,
    actorSecrets:d.secrets.filter(x=>x.scope==='actor').length,privateOnly:d.secrets.filter(x=>x.scope==='author-only').length,
    localConveniences:d.events.filter(e=>e.category==='local').length,
    remoteProcedures:d.actions.filter(a=>a.method==='remote').length,
    emptyConnectors:d.places.filter(x=>x.scope==='anchor-only').length,
    transferRecords:remote.units.length,groupedRecords:remote.units.filter(x=>x.scope==='whole-group').length};
  function open(config){
    plain(config);fields(config,['play','seed','party']);
    check(/^[a-f0-9]{24}$/.test(config.play)&&integer(config.seed,0,4294967295));
    fields(config.party,['hero','ally']);
    for(const [actor,attrs] of Object.entries(config.party)){
      fields(attrs,['small','trained','tools']);
      check(Object.values(attrs).every(v=>typeof v==='boolean'));
    }
    config=A.freeze(structuredClone(config));
    const basis=sha([signature,config]);
    function restore({text,head}){
      check(typeof text==='string'&&text.length<=4*1024*1024&&digest(text)===head);
      const record=A.parse(text,4*1024*1024);
      fields(record,['basis','entries','projection']);
      check(record.basis===basis&&record.entries.length<=512&&A.canonical(record)===text);
      throw Error('Unverified historical rehearsal');
    }
    return Object.freeze({restore});
  }
  return Object.freeze({signature,summary:A.freeze(summary),open,remote});
}
module.exports={prepare};
