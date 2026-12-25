'use strict';
// Opt-in desktop catalog. The original fixed designs retain their revisions.
const fixed=require('../../room-build/assets/accessories/index.cjs');
const {fromModels}=require('../../room-build/assets/catalog/index.cjs');
const {hash,lock,token}=require('../../room-build/assets/catalog/compile.cjs');
const {withDetail}=require('../../room-build/assets/models/finish.cjs');
const {manifest}=require('../../room-build/assets/library/index.cjs');
const legacy=require('../../room-build/authoring/groups/groups.cjs');
const F=require('./furniture/index.cjs'),D=require('./details/index.cjs'),T=require('./templates/index.cjs');
const check=(ok,code)=>{if(!ok)throw Object.assign(new RangeError('Stock '+code),{code});};
const cache=new Map();
function open(options={}){
 check(options&&Object.getPrototypeOf(options)===Object.prototype&&
   Object.keys(options).every(k=>['furniture','details'].includes(k)),'options');
 const {furniture=[],details=[]}=options;
 check(Array.isArray(furniture)&&Array.isArray(details)&&furniture.length<=64&&details.length<=64,'options');
 const key=hash(options);
 if(cache.has(key))return cache.get(key);
 const original=fixed.open();
 const prior=[...require('../../room-build/assets/models/index.cjs').build(),
   ...['storage','adornments','furniture','scenery'].flatMap(k=>
     require('../../room-build/assets/extension/'+k+'.cjs').collection()
       .map(m=>withDetail({...m,source:{type:'original',design:k+'-1'}}))),
   ...require('../../room-build/assets/additions/pieces.cjs').collection().map(withDetail),
   ...require('../../room-build/assets/compact/pieces.cjs').collection().map(withDetail),
   ...require('../../room-build/assets/accessories/pieces.cjs').collection().map(withDetail)];
 const generated=[];
 for(const kind of Object.keys(F.ranges))for(const v of F.variants(kind))
   for(const style of Object.keys(F.styles))generated.push(F.build(kind,v.dimensions,style));
 // Stable shorthand for the ordinary generated table.
 generated.push({...F.build('table'),id:'generated-table'});
 for(const kind of Object.keys(D.dimensions))if(kind!=='dressed-shelf')generated.push(D.build(kind).model);
 for(const request of furniture){
   check(request&&Object.keys(request).every(k=>['kind','dimensions','style'].includes(k)),'furniture');
   generated.push(F.build(request.kind,request.dimensions,request.style));
 }
 for(const request of details){
   check(request&&Object.keys(request).every(k=>['kind','size','state'].includes(k)),'detail');
   generated.push(D.build(request.kind,{...(request.size===undefined?{}:{size:request.size}),
     ...(request.state===undefined?{}:{state:request.state})}).model);
 }
 const models=new Map();
 for(const m of [...prior,...generated]){
   const prior=models.get(m.id);
   check(!prior||hash(prior)===hash(m),'duplicate-design');
   if(!prior)models.set(m.id,m);
 }
 const api=fromModels([...models.values()]);
 for(const m of original.catalog.models)check(api.get(m.id).revision===m.revision,'fixed-revision');
 function resolve(request){
   check(request&&token(request.kind),'request');
   const {ids}=request;
   if(ids!==undefined)check(Array.isArray(ids)&&ids.length&&ids.every(token)&&new Set(ids).size===ids.length,'ids');
   const family=api.candidates(request),selected=ids?ids.map(id=>family.find(m=>m.id===id)):family;
   check(selected.length&&selected.every(Boolean),'missing-role');
   return Object.freeze(selected);
 }
 function shopping(requests){check(Array.isArray(requests),'requests');return lock(requests.map(r=>resolve(r).map(m=>m.id)));}
 const lib=Object.freeze({...api,manifest:manifest(api.catalog),resolve,shopping});
 // Bound the in-process cache for custom size sets.
 if(cache.size>=8)cache.delete(cache.keys().next().value);
 cache.set(key,lib);return lib;
}
function legacyExpansion(intent,policy,catalog){
 const packet=intent.entry?.packet??policy.packet;
 if(!packet?.context||!packet.file||!packet.recipe)return null;
 const groups=intent.groups??packet.recipe.groups;
 const compatible=Array.isArray(groups)&&groups.every(g=>
   Object.hasOwn(legacy.definitions.templates,g.template)&&
   Object.keys(g).every(k=>['parent','template','surface','seats','art','required'].includes(k))&&
   (g.seats===undefined||Array.isArray(g.seats)));
 if(!compatible)return null;
 const context={...packet.context,types:require('../../room-build/authoring/schema/indicators.cjs').typesFromCatalog(catalog)};
 const tree=legacy.expand({...packet.file,objects:intent.objects??packet.file.objects},context,{...packet.recipe,groups});
 const markers=structuredClone(tree.file.objects),components=structuredClone(tree.relations);
 const overrides=intent.overrides??{},variants={},omissions=[...tree.omissions];
 const children=new Map(components.map(c=>[c.id,c]));
 check(overrides&&typeof overrides==='object'&&!Array.isArray(overrides),'overrides');
 for(const [id,override] of Object.entries(overrides)){
   check(children.has(id)&&override&&typeof override==='object'&&!Array.isArray(override)&&
     Object.keys(override).every(k=>['omit','size','model'].includes(k)),'override');
 }
 const removed=new Set();
 let changed=true;
 while(changed){
   changed=false;
   for(const m of markers){
     if(removed.has(m.id))continue;
     const c=children.get(m.id),o=overrides[m.id]??{};
     check(o.omit===undefined||typeof o.omit==='boolean','override');
     if(o.omit||(c&&removed.has(c.parent))){
       check(!m.required&&c,'required-omission');removed.add(m.id);changed=true;
       omissions.push({id:m.id,reason:'override'});
     }
   }
 }
 const visible=markers.filter(m=>!removed.has(m.id));
 const requirements=[];
 for(const m of visible){
   const support=typeof m.support==='string'?m.support:'top',o=overrides[m.id]??{};
   if(o.size!==undefined)check(Array.isArray(o.size)&&o.size.length===3&&o.size.every(n=>Number.isFinite(n)&&n>0),'size');
   if(o.model!==undefined)check(token(o.model),'model');
   const choices=catalog.models.filter(v=>v.kind===m.kind&&v.support===support&&
     (o.model===undefined||v.id===o.model)&&(o.size===undefined||v.size.every((n,i)=>n===o.size[i])));
   check(choices.length||!m.required,'missing-required-model');
   variants[m.id]=choices.map(v=>v.id).sort();
   requirements.push({id:m.id,kind:m.kind,support,required:m.required});
 }
 return {version:1,value:{markers:visible,requirements,variants,
   components:components.filter(c=>!removed.has(c.id)),omissions},findings:[]};
}
function expand(intent,policy={}){
 try{
   check(intent&&intent.version===1,'intent');
   const {catalog}=open(policy.options??{});
   const old=legacyExpansion(intent,policy,catalog);
   if(old)return old;
   const normalized={version:1,room:intent.room,objects:intent.objects,groups:intent.groups,
     overrides:intent.overrides??{},...(intent.environment===undefined?{}:{environment:intent.environment})};
   return T.expand(normalized,{catalog,dressing:policy.dressing??false});
 }catch(e){
   return {version:1,value:null,findings:[{code:e.code??'invalid-stock',owner:'stock',severity:'hold',
     subject:'templates',cause:e.code??'invalid-stock',suggestedChange:'Review the requested roles and dimensions.',evidenceRef:null}]};
 }
}
module.exports={open,expand};
