'use strict';
// Trusted desktop adapter. The witness provider supplies a full current
// decision, never a set of properties to merge into an approval.
const {createHash}=require('node:crypto');
const {isDeepStrictEqual:equal,types}=require('node:util');
const registry=require('../bind.cjs');
const {valid,stamp}=require('../../spell-rulings/host.cjs');
const {scene,sceneCapabilities}=require('./world-scene.cjs');
const {ledger}=require('./knowledge-eligibility.cjs');
const {funding}=require('../../spell-access.cjs');
const {open}=require('../../spell-world/cast.cjs');
const check=ok=>{if(!ok)throw Error('Missing reviewed selector.')};
const integer=Number.isSafeInteger;
const keyed=new Set(['lookup','pilot','local','house','utility','influence','form-choices','identity','upper-influence']);
// Only these direct handlers validate a bounded literal rather than a
// private token. The handler remains authoritative for every allowed value.
const literal=new Set(['elemental-bane','spirit-shroud','guardian-of-nature','destructive-wave','raulothims-psychic-lance']);
// Registration groups identify possible protocols only. Do not use this
// discovery list as a menu, a source of evidence or a list of permissions.
function group(row){
  const d=registry.describe(row);
  if(!d.decision)return 'outside';
  if(['dialogue','contingency'].includes(d.adapter))return d.adapter;
  if(row.casting.length!==1)return 'mixed-time';
  const [[n,when]]=row.casting;
  if(when==='reaction')return 'reaction';
  if(n!==1||!['action','bonus'].includes(when))return 'long';
  if(d.adapter==='direct'&&literal.has(row.id))return 'literal';
  if(d.adapter==='direct')return d.definition?.template==='measured-area'?'lookup':'staged';
  return keyed.has(d.adapter)?'lookup':'unsupported';
}
function groups(library){
  check(library.edition===registry.edition);
  const out={};
  for(const id of registry.ids){
    const k=group(library.lookup(id));
    if(k!=='outside')(out[k]??=[]).push(id);
  }
  return out;
}
// Restrict private evidence to reproducible data. Accessors, proxies, sparse
// arrays and non-JSON values must not collapse into identical handles.
function canonical(x,depth=0){
  check(depth<=32);
  if(x===null||typeof x==='boolean'||typeof x==='string')return x;
  if(typeof x==='number'){check(Number.isFinite(x)&&!Object.is(x,-0));return x}
  check(typeof x==='object'&&!types.isProxy(x));
  const array=Array.isArray(x),keys=Object.keys(x);
  check(Reflect.ownKeys(x).length===keys.length+Number(array));
  if(array)check(keys.length===x.length&&keys.every((k,i)=>String(i)===k));
  else check(Object.getPrototypeOf(x)===Object.prototype);
  const read=k=>{
    const d=Object.getOwnPropertyDescriptor(x,k);
    check(Object.hasOwn(d,'value'));
    return canonical(d.value,depth+1);
  };
  return array?keys.map(read):Object.fromEntries(keys.sort().map(k=>[k,read(k)]));
}
function entry(s,actor,row,protocol,g,view,input){
  const pair=canonical(input),{record:r,label}=pair;
  check(Object.keys(pair).length===2&&typeof label==='string'&&label.trim()===label&&label&&
    !/[\x00-\x1f\x7f]/.test(label)&&r?.reviewed===true&&r.actor===actor&&r.spell===row.id&&
    r.revision===s.revision&&r.place===g.id&&r.stamp===g.stamp&&stamp(r.stamp)&&
    integer(r.rank)&&r.rank>=row.level&&r.rank<=(row.level?7:0)&&Array.isArray(r.subjects));
  for(const k of r.subjects){
    check(valid(k)&&Object.hasOwn(s.units,k)&&view.known(actor,k)&&!s.units[k].hidden&&
      s.units[k].place===r.place&&!s.units[k].destroyed&&!s.units[k].dead);
  }
  if(protocol==='staged')check(valid(r.token)&&equal(s.localChoice,r));
  else check(!s.localChoice);
  if(protocol==='literal'){
    check(valid(r.token)&&Object.keys(r).length===9);
    if(row.id==='raulothims-psychic-lance')check(r.token==='visible'&&r.subjects.length===1);
  }
  const decision=protocol!=='lookup'?r.token:
    'w-'+createHash('sha256').update(JSON.stringify([registry.edition,pair])).digest('hex');
  return {record:r,plan:{id:r.spell,rank:r.rank,targets:[...r.subjects],target:label,decision}};
}
function create(library,geometryFor,selection,approvedFor){
  check(library.edition===registry.edition&&typeof geometryFor==='function'&&
    typeof approvedFor==='function'&&Array.isArray(selection)&&new Set(selection).size===selection.length);
  const rows=new Map(),config=new Map();
  // No cached decision table. Resolve from fresh trusted state on every
  // quote and confirmation, even when looking up a now spent final slot.
  function current(s,actor,id){
    const {row,protocol}=rows.get(id);
    if(s.turn.active!==actor||!['field','room','board'].includes(s.context)||
      !s.casters?.[actor]||s.units[actor]?.dead||s.units[actor]?.mayCast===false||
      s.triggerPending||s.legacyPending||s.pending||
      Object.values(s.counterOffers??{}).some(ids=>ids.includes(actor)))return [];
    const g=geometryFor(s,actor);
    if(!sceneCapabilities(s,g,{id,actor,revision:s.revision,stamp:s.sceneStamp,needs:['clock']}).ready)return [];
    const raw=approvedFor(s,actor,id);
    if(!Array.isArray(raw)||types.isProxy(raw)||!raw.length)return [];
    const frame=scene(s,actor,g),list=[],labels=new Set(),keys=new Set(),proofs=new Set();
    for(const x of raw){
      let item;
      try{item=entry(s,actor,row,protocol,g,frame,x)}catch{continue}
      const {record,plan}=item,caption=JSON.stringify([plan.rank,plan.target]),proof=JSON.stringify(record);
      const key=protocol==='literal'?JSON.stringify([plan.rank,plan.targets,plan.decision]):plan.decision;
      if(keys.has(key)||labels.has(caption)||proofs.has(proof))return [];
      keys.add(key);labels.add(caption);proofs.add(proof);
      list.push(item);
    }
    return list;
  }
  for(const id of selection){
    const row=library.lookup(id);
    check(row?.id===id);
    const protocol=group(row);
    check(protocol==='lookup'||protocol==='staged'||protocol==='literal');
    rows.set(id,{row,protocol});
    if(protocol==='lookup')config.set(id,{lookup:(s,actor)=>Object.fromEntries(
      current(s,actor,id).map(({plan,record})=>[plan.decision,record]))});
  }
  // spell-options enumerates every grant of a rank, including rituals.
  // This selector has no authority to start a deferred cast. A staged
  // handler reads s.localChoice directly, so recheck its witness here too.
  const handlers=Object.freeze(registry.bind(library,selection,config).map(h=>{
    check(h.kind==='local-effect'&&typeof h.bind==='function');
    return Object.freeze({...h,bind(s,q,...args){
      check(q.mode!=='ritual'&&q.trigger===null&&!q.ready&&q.id===h.id);
      if(rows.get(h.id).protocol!=='lookup')check(current(s,q.actor,h.id).some(({plan})=>
        plan.decision===q.decision&&plan.rank===q.rank&&equal(q.targets,plan.targets)));
      return h.bind(s,q,...args);
    }});
  }));
  const cast=open(library,geometryFor,handlers);
  const access=ledger(library,geometryFor,selection);
  function plans(s){
    const actor=s.turn.active,p=s.casters?.[actor],result=[];
    if(!p||p.actor!==actor||s.pending||s.review||s.interrupt||s.focusSave)return result;
    const allowed=new Set(geometryFor(s,actor)?.permitted?.[actor]??[]);
    for(const id of rows.keys()){
      if(!allowed.has(id))continue;
      const routes=s.spellLedger?access.routes(s,id):funding(p,id);
      if(!routes.length)continue;
      for(const {plan} of current(s,actor,id)){
        const {target,...choice}=plan;
        // Verify the canonical handler, not just target count or an ID. Full
        // review and settlement remain with the ordinary decision reader.
        const offered=routes.some(({rank,mode,provider})=>{
          if(rank!==plan.rank||mode==='ritual')return false;
          const q={...choice,schema:1,actor,revision:s.revision,mode,provider,trigger:null};
          try{
            const staged=s.spellLedger?access.project(s,q):s;
            cast.quote(staged,q);
            return true;
          }catch{return false}
        });
        if(offered)result.push(plan);
      }
    }
    return result;
  }
  return Object.freeze({plans,handlers});
}
module.exports=Object.freeze({create,groups});
