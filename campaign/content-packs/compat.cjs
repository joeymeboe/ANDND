'use strict';
// The caller supplies reviewed digests, campaign permissions and revision
// pins from its own store. Never take policy from a downloaded document.
const {Area:A}=require('../game-runtime.cjs');
const {isProxy}=require('node:util').types;
const shared=require('../../game/content-packs/compat.js')(A);
const {check,fields,read,verifyManifest,sha,slug,limits}=shared;
const issued=new WeakSet();
const isResolved=value=>issued.has(value);
function inert(o){
  check(o&&typeof o==='object'&&!isProxy(o),'schema');
  const proto=Object.getPrototypeOf(o);
  check(proto===Object.prototype||proto===null||Array.isArray(o)&&proto===Array.prototype);
  for(const k of Reflect.ownKeys(o)){
    const d=Object.getOwnPropertyDescriptor(o,k);
    check(typeof k==='string'&&Object.hasOwn(d,'value')&&(d.enumerable||Array.isArray(o)&&k==='length'));
  }
}
const point=v=>Array.isArray(v)&&v.length===2&&v.every(n=>A.integer(n,0,63));
function map(d){
  fields(d,'palette entry exit anchor cells');
  check(slug(d.anchor)&&point(d.entry)&&point(d.exit)&&d.entry.join()!==d.exit.join()&&
    Array.isArray(d.cells)&&A.integer(d.cells.length,2,1024)&&d.cells.every(point),'geometry');
  const left=new Set(d.cells.map(v=>v.join()));
  check(left.size===d.cells.length&&left.has(d.exit.join())&&left.delete(d.entry.join()),'geometry');
  const work=[d.entry];
  for(const [x,y] of work)for(const p of [[x-1,y],[x+1,y],[x,y-1],[x,y+1]])
    if(left.delete(p.join()))work.push(p);
  check(!left.size,'geometry');
  return {palette:d.palette};
}
function project(def){
  fields(def,'id kind name page levels data');
  const d=def.data;
  let data;
  switch(def.kind){
    case 'map':data=map(d);break;
    case 'spell':
      fields(d,'template level range hit classes');fields(d.hit,'type count sides');
      check(d.template==='ranged-attack'&&['fire','cold','force'].includes(d.hit.type)&&
        A.integer(d.hit.count,1,4)&&[4,6,8,10].includes(d.hit.sides),'template');
      check(Array.isArray(d.classes)&&d.classes.length===1&&d.classes[0]==='wizard','grant');
      data={level:d.level,range:d.range};break;
    case 'class':{
      fields(d,'hitDie saves skills choose feature levels');
      fields(d.feature,'name template die rest');
      const {template,...feature}=d.feature;
      check(template==='self-heal','template');
      data={...d,feature};break;
    }
    case 'background':data=d;break;
    default:check(false,'kind');
  }
  return shared.definition({...def,data});
}
// DFS over exact content identities. Sort every independent root to make
// insertion order irrelevant. No I/O or recursive path construction.
function orderFor(roots,dependencies){
  const order=[],visiting=new Set(),done=new Set();
  function visit(key){
    if(done.has(key))return;
    check(!visiting.has(key),'cycle');
    check(done.size+visiting.size<limits.manifests,'size');
    visiting.add(key);
    for(const dep of dependencies(key))visit(dep);
    visiting.delete(key);done.add(key);order.push(key);
  }
  for(const key of [...roots].sort())visit(key);
  return order;
}
function resolve(bundle,policy){
  inert(bundle);
  fields(bundle,'campaign roots manifests objects');
  const {campaign,roots,manifests,objects}=bundle;
  for(const part of [roots,manifests,objects])inert(part);
  check(slug(campaign)&&campaign===policy?.campaign&&Array.isArray(policy.allowed),'campaign');
  check(policy.pins&&typeof policy.pins==='object'&&!Array.isArray(policy.pins)&&
    Object.values(policy.pins).every(sha),'revision');
  check(Array.isArray(roots)&&A.integer(roots.length,1,limits.manifests)&&
    roots.every(sha)&&new Set(roots).size===roots.length,'roots');
  check(manifests&&objects&&typeof manifests==='object'&&typeof objects==='object'&&
    !Array.isArray(manifests)&&!Array.isArray(objects)&&Object.keys(manifests).length<=limits.manifests&&
    Object.keys(objects).length<=limits.files,'size');
  const docs=new Map();
  orderFor(roots,key=>{
    check(Object.hasOwn(manifests,key),'missing');
    const m=verifyManifest(manifests[key],key,policy);
    docs.set(key,m);return m.dependencies;
  });
  check(docs.size===Object.keys(manifests).length,'unused');
  // Equivalent complete closures have one order even when a caller also
  // lists a transitive prerequisite as an explicit root.
  const order=orderFor([...docs.keys()],key=>docs.get(key).dependencies);
  const pins={...policy.pins},packs=new Set(),owners=new Map();
  const definitions={},entries=[],publicObjects={},used=new Set();
  function pin(key,digest){
    check(!Object.hasOwn(pins,key)||pins[key]===digest,'revision');
    pins[key]=digest;
  }
  let count=0,bytes=0;
  for(const key of order){
    const m=docs.get(key),name=m.namespace+':'+m.id;
    check(!packs.has(name)&&(!owners.has(m.namespace)||owners.get(m.namespace)===m.publisher),'collision');
    packs.add(name);owners.set(m.namespace,m.publisher);
    pin('pack:'+name+'@'+m.revision,key);
    bytes+=m.limits.bytes;count+=m.files.length;
    check(bytes<=limits.total&&count<=limits.files,'size');
    for(const f of m.files){
      const {id,kind,sha256}=f;
      check(!Object.hasOwn(definitions,id),'collision');
      check(policy.allowed.includes(id),'permission');
      check(Object.hasOwn(objects,sha256),'missing');
      const def=read(objects[sha256],limits.object,sha256,f.bytes);
      check(def?.id===id&&def.kind===kind,'binding');
      const safe=project(def),raw=A.canonical(safe),hash=A.hash(raw);
      pin('option:'+id+'@'+m.revision,sha256);
      definitions[id]=def;used.add(sha256);
      entries.push({id,kind,name:def.name,source:m.source,page:def.page,levels:def.levels,
        revision:m.revision,bytes:A.size(raw),sha256:hash});
      publicObjects[hash]=raw;
    }
  }
  check(used.size===Object.keys(objects).length,'unused');
  entries.sort((a,b)=>a.id<b.id?-1:1);
  const digest=A.hash(A.canonical({format:1,campaign,order}));
  const index={format:1,campaign,set:digest,entries},raw=A.canonical(index),indexDigest=A.hash(raw);
  shared.verify(raw,publicObjects,{campaign,set:digest,indexDigest,client:policy.client});
  const out=A.freeze({digest,index,indexDigest,publicObjects,definitions,order,pins});
  issued.add(out);return out;
}
module.exports=Object.freeze({resolve,isResolved,orderFor,verifyManifest,limits,capabilities:shared.capabilities});
