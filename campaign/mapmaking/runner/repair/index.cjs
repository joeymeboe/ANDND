'use strict';
const {clearance}=require('../../../room-build/placement/clearance/index.cjs');
const {assemble}=require('../../../room-build/placement/assembly/index.cjs');
const {expand}=require('../../../room-build/authoring/groups/groups.cjs');
const {finding}=require('../brief/index.cjs');

// Filtering precedes fitting. A secret cannot move a visible piece.
// A partially visible legacy arrangement may not invent any missing parts.
function scoped(packet,ids){
  if(!ids)return packet;
  const seen=new Set(ids);
  const {context,file,recipe}=packet;
  const tree=expand(file,context,recipe);
  const filtered={...file,objects:file.objects.filter(m=>seen.has(m.id))};
  const groups=recipe.groups.filter(g=>seen.has(g.parent));
  for(const r of tree.relations)if(seen.has(r.parent)!==seen.has(r.id))throw {reason:'partial-group'};
  return {...packet,file:filtered,recipe:{...recipe,groups},
    context:{...context,actions:context.actions.filter(a=>seen.has(a.id))}};
}
function repair(intent,library,options={}){
 const attempts=[];
 const hold=(code,subject)=>({version:1,value:null,attempts,findings:[
   {...finding(code,subject,'Review the measured constraints or supply a compatible size.'),evidenceRef:'repair'}]});
 try{
  if(intent.version!==1)return hold('version');
  const {room}=intent.entry,packet=scoped(intent.entry.packet,options.visible);
  const mask=clearance(room,{interactions:packet.context.actions.map(a=>({action:a.action,side:a.wall}))});
  const catalog=library.catalog;
  const {fixed={},preferred={},assess=()=>({score:0}),maxAttempts=12}=options;
  const markers=expand(packet.file,packet.context,packet.recipe).file.objects;
  const byId=new Map(markers.map(m=>[m.id,m]));
  for(const [id,model] of Object.entries(fixed))if(byId.has(id)&&!catalog.models.some(v=>v.id===model&&v.kind===byId.get(id).kind))return hold('fixed-design',id);
  const queue=[preferred,{}],tried=new Set();
  let best=null;
  while(queue.length&&attempts.length<Math.min(maxAttempts,64)){
    const variants=Object.fromEntries(Object.entries({...queue.shift(),...fixed}).filter(([k])=>byId.has(k)).sort());
    const stamp=JSON.stringify(variants);
    if(tried.has(stamp))continue;
    tried.add(stamp);
    const row={variants};attempts.push(row);
    let plan;
    try{plan=assemble(packet,catalog,mask,{variants,limit:options.limit})}
    catch(e){row.issue=e.reason||e.code||'assembly';row.marker=e.id||'room';continue}
    const feedback=assess(structuredClone(plan));
    if(feedback.blocked||!Number.isFinite(feedback.score))row.issue='visual-conflict';
    else{
      row.score=feedback.score+plan.omissions.length;
      if(!best||row.score<best.score)best={plan,score:row.score,selected:attempts.length-1};
      if(row.score===0)break;
    }
    // A reviewer may identify a focal piece, never set a pose or change a route.
    for(const id of feedback.retry??[]){
      const m=byId.get(id);
      if(!m||Object.hasOwn(fixed,id))continue;
      for(const v of catalog.models)if(v.kind===m.kind)queue.push({...variants,[id]:v.id});
    }
  }
  if(!best)return hold(attempts.at(-1)?.issue||'no-fit',attempts.at(-1)?.marker);
  return {version:1,value:{...best,attempts,protectedZones:mask.zones.length},findings:[]};
 }catch(e){return hold(e.reason||e.code||'invalid-layout')}
}
module.exports={repair,scoped};
