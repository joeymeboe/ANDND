'use strict';
// Compare validated source records by stable ID. File order, key order and
// file-only moves have no effect on the required editor checks.
const {parseArgs,isDeepStrictEqual:same}=require('node:util');
const {read,compile}=require('./build.cjs');
const kinds=['models','figures','items'];
const usage='node tools/character-assets/impact.cjs --before DIRECTORY | --model ID [--model ID ...]';
function index(dir){
 const data={models:new Map(),figures:new Map(),items:new Map()};
 const files=new Map(),entries=read(dir,(entry,file)=>files.set(entry,file));
 compile(entries);
 for(const entry of entries)for(const kind of kinds)for(const row of entry[kind]||[])
  data[kind].set(row.id,{file:files.get(entry),row});
 return data;
}
function impact({before,model=[]},current){
 if((before!==undefined)===!!model.length||before==='')throw Error('Choose one mode. '+usage);
 const now=index(current),old=before===undefined?now:index(before);
 const selected=new Set(model);
 for(const id of selected)if(!now.models.has(id))throw Error('Unknown model '+id);
 const report={models:[],figures:[],items:[],moved:[],possibleRenames:[],checks:[]};
 for(const kind of kinds){
  const a=old[kind],b=now[kind],rows=report[kind];
  for(const id of [...new Set([...a.keys(),...b.keys()])].sort()){
   const from=a.get(id),to=b.get(id);
   if(from&&to&&from.file!==to.file)report.moved.push({kind,id,from:from.file,to:to.file});
   const status=!from?'added':!to?'removed':!same(from.row,to.row)?'modified':
    kind==='models'&&selected.has(id)?'requested':null;
   if(kind==='models'&&status)selected.add(id);
   const dependencies=kind==='models'||!to?[]:[...new Set(to.row.parts.map(p=>p.model).filter(m=>selected.has(m)))].sort();
   if(!status&&!dependencies.length)continue;
   const change={id,file:(to||from).file,status:status||'dependent'};
   if(dependencies.length)change.models=dependencies;
   if(from&&to&&from.row.label!==to.row.label)change.label={from:from.row.label,to:to.row.label};
   rows.push(change);
   if(to&&kind!=='models')report.checks.push('node tools/character-assets/check.cjs --'+(kind==='items'?'item':'figure')+' '+id);
  }
  // A new ID is a new identity, even with identical content. Offer a hint
  // only when both directions match uniquely. Keep removals explicit.
  const removed=rows.filter(r=>r.status==='removed'),added=rows.filter(r=>r.status==='added');
  const content=({id,...rest})=>rest;
  const matches=(x,y)=>same(content(a.get(x.id).row),content(b.get(y.id).row));
  for(const x of removed){
   const candidates=added.filter(y=>matches(x,y));
   if(candidates.length===1&&removed.filter(z=>matches(z,candidates[0])).length===1)
    report.possibleRenames.push({kind,from:x.id,to:candidates[0].id});
  }
 }
 return report;
}
if(require.main===module){
 try{
  const {values,tokens}=parseArgs({tokens:true,options:{before:{type:'string'},model:{type:'string',multiple:true},help:{type:'boolean'}}});
  if(tokens.filter(t=>t.name==='before').length>1)throw Error('Pass --before once');
  console.log(values.help?usage:JSON.stringify(impact(values),null,2));
 }catch(e){console.error(e.message);process.exitCode=1}
}
module.exports=impact;
