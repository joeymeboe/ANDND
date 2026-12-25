'use strict';
// Build-time and desktop input. The signed worker receives only the validated
// JSON snapshot, with no filesystem reader or campaign-supplied executable.
const {authored,catalog,root}=require('../catalog66/index.cjs');
const {sha}=require('../compiler64/verify.cjs');
const declarations=require('./declarations.json');
let cached;
function snapshot({id,reader,pack,environment}){
 if(reader!=='standard-2014'||pack.id!==id||environment.campaign!==id||environment.revision!==pack.revision)
   throw Error('World identity mismatch');
 for(const join of declarations.joins){
   const action=pack.events.find(r=>r.id===join.anchor),area=environment.areas[action?.area];
   if(!area?.anchors[join.anchor])throw Error('Missing declared threshold');
 }
 for(const row of pack.encounters){
   const profile=declarations.profiles[row.foe.name];
   if(!profile||!['ac','hp','attack','damage'].every(key=>row.foe[key]===profile[key]))throw Error('Missing encounter profile');
 }
 const body=JSON.stringify({pack,environment},(key,value)=>{
   if(['__proto__','constructor','prototype'].includes(key)||
      ['function','bigint','symbol'].includes(typeof value)||
      (typeof value==='number'&&!Number.isFinite(value)))throw Error('Invalid world data');
   return value;
 });
 return {revision:sha(body),body};
}
// Enumerate and select from the same validated bytes. There is exactly one
// world dependency per process. A live session can never switch it in place.
// The directory belongs to the host and is never derived from a save or pack.
function registry(directory=root){
 const rows=catalog(directory).filter(c=>c.reader==='standard-2014').map(row=>{
   const {id,title,summary,count}=row;
   return {id,title,summary,count,...snapshot(row)};
 });
 const entries=Object.freeze(rows.map(({body,...v})=>Object.freeze(v)));
 function select(id,revision){
   if(cached)throw Error('World dependency already bound');
   const row=rows.find(v=>v.id===id&&v.revision===revision);
   if(!row)throw Error('Unregistered world revision');
   cached=row;
   return load();
 }
 return Object.freeze({entries,select});
}
function load(){
 cached??=snapshot(authored('pool-road-preview'));
 return {revision:cached.revision,...JSON.parse(cached.body)};
}
module.exports=Object.freeze({load,registry});
