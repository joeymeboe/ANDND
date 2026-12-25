'use strict';
// Local author input never supplies movement, source evidence or code.
// The caller resolves the independent record before parsing an instruction.
const {isDeepStrictEqual:equal}=require('node:util');
const {review,pin}=require('../../../room-build/authoring/workflow/review.cjs');
const {expand}=require('../../../room-build/authoring/groups/groups.cjs');
const check=(ok,code)=>{if(!ok)throw Object.assign(new TypeError(code),{code})};
function plain(x,depth=0){
  check(depth<48,'depth');
  if(x===null||typeof x==='string'||typeof x==='boolean'||Number.isFinite(x))return;
  check(x&&typeof x==='object'&&(Array.isArray(x)||Object.getPrototypeOf(x)===Object.prototype),'data-only');
  for(const k of Reflect.ownKeys(x)){
    const d=Object.getOwnPropertyDescriptor(x,k);
    check(typeof k==='string'&&!['__proto__','prototype','constructor','eval','script','module','execute'].includes(k)&&'value' in d,'data-only');
    plain(d.value,depth+1);
  }
}
function fields(x,allowed){
  check(x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).every(k=>allowed.includes(k)),'field');
}
function finding(code,subject='input',suggestedChange='Check the referenced source and marker.'){
 return {code,owner:1,severity:'hold',subject,cause:code,suggestedChange,evidenceRef:'brief'};
}
function fromShort(input,refs,context){
  fields(input,['version','room','sourceRevision','objects','environment','groups','overrides','style']);
  check(input.version===1&&input.room===refs.room.id,'room-version');
  const claims=new Map(refs.brief.items.map(i=>[i.id,i]));
  const objects=input.objects.map(m=>{
    fields(m,['id','kind','role','region','facing','support','wall','required','source','certainty','action','visibility','clearance']);
    const item=claims.get(m.id);
    check(item&&(!m.kind||!m.role||m.kind===m.role),'reference');
    const claim=item.claims.find(c=>c.source===m.source)||item.claims.find(c=>c.region)||item.claims[0];
    const source=m.source??claim.source;
    const action=context.actions.find(a=>a.id===m.id)?.action??null;
    const {role,...user}=m;
    const artistic=refs.brief.sources.some(s=>s.id===source&&s.role==='style');
    return {id:m.id,kind:role??item.kind,required:item.required,source,action,
      clearance:action?'front':'none',visibility:'when-visible',certainty:artistic?'artistic':'reviewed',
      ...claim,...user};
  });
  return {version:1,context,file:{version:1,room:input.room,units:'half-foot',objects},
    recipe:{version:1,room:input.room,style:input.style??refs.packet?.recipe?.style??'house-quiet',groups:input.groups??[]}};
}
function normalize(input,references){
 try{
  plain(input);
  const refs=references,context=refs.context??refs.packet.context;
  const {room,brief}=refs;
  check(room.id===context.room&&equal(room.outline,context.outline)&&!room.hold,'register');
  const sourceRevision=pin([room,brief,context.actions]);
  if(input.sourceRevision!==undefined)check(input.sourceRevision===sourceRevision,'stale');
  let packet;
  if(Object.hasOwn(input,'packet')){
    fields(input,['packet','brief','room','roles']);
    fields(input.packet,['version','context','file','recipe']);
    check(equal(input.room,room)&&equal(input.brief,brief)&&equal(input.packet.context,context)
      &&equal(input.roles??{},refs.roles??{})&&(!Object.hasOwn(input.packet,'version')||input.packet.version===1),'reference');
    packet=input.packet;
  }else packet=fromShort(input,refs,context);
  for(const a of context.actions)check(room.actions.some(r=>r.key===a.action&&r.visual===true),'unknown-action');
  const {file,recipe}=packet,tree=expand(file,context,recipe);
  const comparison=review(tree.file,context,brief);
  if(comparison.queue.length)return {version:1,value:null,findings:comparison.queue.map(q=>finding(q.code,q.id))};
  const value={version:1,room:room.id,sourceRevision,environment:input.environment??{},objects:file.objects,
    groups:recipe.groups,overrides:input.overrides??{},contacts:room.contacts,
    entry:{room,brief,packet,roles:refs.roles??{}}};
  return {version:1,value:structuredClone(value),findings:[]};
 }catch(error){return {version:1,value:null,findings:[finding(error.code||'invalid-record')]}}
}
module.exports={normalize,plain,finding};
