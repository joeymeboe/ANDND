// Offline join between the source review and map register. An index entry
// never grants play or permission to project an unreviewed map.
'use strict';
const {Area:A}=require('./game-runtime.cjs');
const {register}=require('./room-register.cjs');
const {valid}=A;

function index(rows,key){
 const result=new Map();
 for(const row of rows){
   valid(typeof row[key]==='string'&&!result.has(row[key]),'Conflicting source identity');
   result.set(row[key],row);
 }
 return result;
}
function consume(table,id,unit){
 const row=table.get(id);
 valid(row&&row.unit===unit,'Unmatched source');
 table.delete(id);
 return row;
}
function join({regions,anchors,layout,citations,coverage}){
 const revision=regions.revision;
 valid(/^[a-f0-9]{64}$/.test(revision)&&[anchors,layout,citations].every(doc=>doc.revision===revision),'Stale handoff');
 valid(anchors.authority==='review-only'&&layout.authority==='review-only','Expected review material');
 const catalog=register(regions);
 const units=new Map(Object.entries(citations.units)),figures=index(anchors.figures,'id');
 const keys=index(anchors.keys,'id'),frames=index(layout.units,'unit');
 const queue={revision,source:catalog.digest,format:1,authority:'review-only',leads:[],places:[]};
 const count={pages:units.size,groups:regions.regions.length,heldPages:0,heldFigures:0,
   framePages:0,maps:0,otherViews:0,handouts:0,keys:keys.size,offVolume:coverage.outsideVolume};
 const bins=new Map([['map or diagram','maps'],['additional view','otherViews'],['handout','handouts']]);
 valid(count.pages===coverage.pages&&count.groups===coverage.sections&&count.keys===coverage.keys);
 const unique=new Set();
 for(const g of regions.regions){
   valid(g.authority==='review-only');
   const remaining={keys:new Set(g.keys),figures:new Set(g.figures),blocked:new Set(g.blocked)};
   valid(remaining.blocked.size===g.blocked.length);
   for(const id of g.units){
     const u=units.get(id);
     valid(u&&u.id===id&&u.section===g.id&&u.approval==='withheld','Wrong section');
     units.delete(id);
     for(const f of u.figures){
       valid(typeof f==='string'&&!unique.has(f),'Reused figure');
       unique.add(f);
     }
     if(u.status==='reserved'){
       // Count omissions without using their content as map data.
       valid(remaining.blocked.delete(id)&&!frames.has(id)&&!u.keys.length);
       count.heldPages++;
       count.heldFigures+=u.figures.length;
       continue;
     }
     const ref=consume(frames,id,id);
     valid(u.status==='review-only'&&ref.source===u.pin&&u.pdf===ref.pdf&&ref.group===g.id);
     if(u.figures.length){
       valid(/^[0-9a-f]{64}$/.test(ref.raster.pin)&&ref.raster.size.length===2&&
         ref.raster.size.every(n=>Number.isSafeInteger(n)&&n>0),'Missing preview');
       count.framePages++;
     }
     for(const f of u.figures){
       const record=consume(figures,f,id);
       valid(remaining.figures.delete(f)&&bins.has(record.kind),'Missing or unknown figure type');
       count[bins.get(record.kind)]++;
       queue.leads.push({region:g.id,unit:id,figure:f,kind:record.kind,raster:ref.raster.pin,
         state:'pending',model:null});
     }
     for(const key of u.keys){
       const record=consume(keys,key,id);
       valid(remaining.keys.delete(key)&&typeof record.kind==='string');
       // A printed key may refer to a different page's figure. No spatial
       // association can be inferred merely from their page or section.
       queue.places.push({region:g.id,unit:id,key,kind:record.kind,state:'pending',model:null});
     }
   }
   valid(Object.values(remaining).every(set=>!set.size),'Unmatched region entry');
 }
 valid(!units.size&&!frames.size&&!keys.size&&!figures.size,'Unassigned entry');
 valid(count.heldFigures+queue.leads.length===coverage.figures&&unique.size===coverage.figures);
 valid(queue.leads.length===catalog.summary.figures&&queue.places.length===catalog.summary.keys);
 valid(catalog.summary.packages===0&&catalog.summary.pending===queue.leads.length);
 return {catalog,queue,count};
}
module.exports={join};
