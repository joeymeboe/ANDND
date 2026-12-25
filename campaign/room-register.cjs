// Produce a private source-to-model register. Count leads separately from
// approved geometry. No projection is playable until the source owner approves.
'use strict';
const {Area:A}=require('./game-runtime.cjs');
const {audit}=require('./scene-audit.cjs');
function register(source,reviews=[]){
 A.valid(source.format===1&&Array.isArray(source.regions)&&source.regions.length>0,'Expected region inventory');
 const claims=new Map(),ids=new Set(),owners=new Map(),packages=new Map();
 const result={format:'andnd.catalog.1',revision:source.revision,digest:A.hash(A.canonical(source)),regions:[]};
 const groups=['units','keys','figures','bindings'];
 for(const x of source.regions){
   A.valid(typeof x.id==='string'&&!ids.has(x.id),'Duplicate region');
   ids.add(x.id);
   for(const group of groups){
     A.valid(Array.isArray(x[group]),'Incomplete regional ledger');
     for(const id of x[group]){
       const key=group+'#'+id;
       A.valid(typeof id==='string'&&!owners.has(key),'Unresolved asset alias');
       owners.set(key,x);
     }
   }
 }
 for(const rec of reviews){
   A.keys(rec,'figure region source state reason','raw place');
   const region=owners.get('figures#'+rec.figure);
   A.valid(region&&region.id===rec.region&&!claims.has(rec.figure)&&rec.source===result.digest&&A.plain(rec.reason),'Unmatched review');
   A.valid(['staged','reference','duplicate','pending'].includes(rec.state),'Invalid disposition');
   const row={id:rec.figure,state:rec.state,reason:rec.reason};
   if(['staged','duplicate'].includes(rec.state)){
     A.valid(region.authority==='approved'&&typeof rec.raw==='string','Unapproved source');
     const area=A.read(rec.raw);
     A.valid(area.rooms?.some(r=>r.place===rec.place),'Missing room binding');
     if(!packages.has(area.digest))packages.set(area.digest,audit(area));
     row.place=rec.place;row.digest=area.digest;
   }else A.valid(!('place' in rec)&&!('raw' in rec),'Unapproved model');
   claims.set(rec.figure,row);
 }
 for(const row of claims.values())if(row.state==='duplicate'){
   A.valid([...claims.values()].some(v=>v.state==='staged'&&v.place===row.place&&v.digest===row.digest),'Missing primary view');
 }
 for(const region of source.regions){
   const figures=region.figures.map(id=>claims.get(id)??{id,state:'pending',reason:'Review the figure, its legend and keyed references.'});
   result.regions.push({id:region.id,authority:region.authority,units:region.units,keys:region.keys,
     bindings:region.bindings,figures});
 }
 const all=source.regions,figures=result.regions.flatMap(x=>x.figures);
 result.summary={regions:all.length,reviewOnly:all.filter(x=>x.authority!=='approved').length,
   units:all.reduce((n,x)=>n+x.units.length,0),keys:all.reduce((n,x)=>n+x.keys.length,0),
   figures:figures.length,pending:figures.filter(x=>x.state==='pending').length,packages:packages.size};
 return result;
}
module.exports={register};
