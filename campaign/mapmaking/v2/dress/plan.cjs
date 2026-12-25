'use strict';
const runner=require('../../runner/index.cjs');
const furniture=require('../../stock/furniture/index.cjs');
const {unitsPerSquare}=require('../../../room-build/placement/coordinates.cjs');
const {compare}=require('../../../room-build/placement/solver/fit.cjs');

// The permission applies only to a short, unpinned style brief. Never
// translate a measurement, a relationship onto another support, a hidden
// object or an interaction. Refuse the whole move if any child is locked.
function flexibleGroups(input,intent,fixed){
  const instruction=input.instruction;
  if(input.policy?.flexibleDecor!==true||!instruction?.objects||instruction.sourceRevision!==undefined||
     input.observation||input.projection||input.arrangements||instruction.groups?.length||intent.groups.length||
     Object.keys(intent.overrides).length)return [];
  const styles=new Set(intent.entry.brief.sources.filter(s=>s.role==='style').map(s=>s.id));
  const items=new Map(intent.entry.brief.items.map(m=>[m.id,m]));
  const allowed=m=>{
    const spec=instruction.objects.find(o=>o.id===m.id);
    return spec&&Object.keys(spec).every(k=>['id','role','kind'].includes(k))&&
      !Object.hasOwn(fixed,m.id)&&m.action===null&&m.visibility==='when-visible'&&
      m.certainty==='artistic'&&styles.has(m.source)&&items.get(m.id)?.claims.length===1;
  };
  const list=intent.objects;
  function group(m){return [m,...list.filter(n=>n.support?.parent===m.id).flatMap(group)]}
  return list.filter(m=>m.support==='floor'&&m.required)
    .map(group).filter(g=>g.every(allowed)).sort((a,b)=>compare(a[0].id,b[0].id));
}

// Use the stock generator when even the smallest required accessory
// cannot sit on any existing top. The generator reserves a one-unit
// border. Full assembly still decides the true rotated multi-object fit.
function supportRequest(group,lib){
  const [root,...others]=group;
  const kids=others.filter(m=>m.required&&m.support.parent===root.id);
  if(!kids.length||!['table','desk','cabinet','wardrobe','shelf','nightstand'].includes(root.kind))return null;
  const boxes=kids.map(m=>lib.catalog.models.filter(v=>v.kind===m.kind&&v.support==='top')
    .map(v=>[...v.footprint].sort((a,b)=>b-a))
    .sort(([a,b],[c,d])=>a*b-c*d||a-c)[0]);
  if(boxes.some(x=>!x))return null;
  const fits=lib.catalog.models.some(v=>v.kind===root.kind&&v.support==='floor'&&
    v.surfaces.some(s=>s.id==='top'&&boxes.every(([a,b])=>a<=Math.max(...s.size)&&b<=Math.min(...s.size))&&
      boxes.reduce((n,[a,b])=>n+a*b,0)<=s.size[0]*s.size[1]));
  if(fits)return null;
  const kind=root.kind;
  const {dimensions:d}=furniture.variants(kind)[0];
  const width=Math.max(d.width,boxes.reduce((n,[a])=>n+a,2));
  const depth=Math.max(d.depth,Math.max(...boxes.map(b=>b[1]))+2);
  const dimensions={width,depth,height:d.height};
  try{return {request:{kind,dimensions},model:furniture.build(kind,dimensions).id}}
  catch{return null}
}

// Ordered independently of object names or case numbers. Preserve the
// wall first, then consider a free-standing pose for floor furniture.
// The bounded translation never enlarges the original regions.
function moves(root){
  const list=[];
  const half=unitsPerSquare/2;
  for(let x=-3;x<=3;x++)for(let y=-3;y<=3;y++){
    if(Math.abs(x)+Math.abs(y)>4)continue;
    for(const detach of root.wall?[false,true]:[false]){
      const dx=x*half,dy=y*half;
      list.push({dx,dy,detach,cost:Math.abs(dx)+Math.abs(dy)+(detach?unitsPerSquare:0)});
    }
  }
  return list.sort((a,b)=>a.cost-b.cost||Number(a.detach)-Number(b.detach)||a.dy-b.dy||a.dx-b.dx);
}
function proposal(input,groups,edits){
  if(!edits.size)return input;
  const output=structuredClone(input),{brief,packet}=output.entry;
  const provenance=runner.digest([brief,[...edits]]);
  const source='decor-'+provenance.slice(0,24);
  packet.context.sources.push(source);
  brief.sources.push({id:source,role:'style',digest:provenance});
  for(const group of groups){
    const change=edits.get(group[0].id);
    if(!change)continue;
    for(const m of group){
      const c=brief.items.find(row=>row.id===m.id).claims[0];
      c.source=source;
      c.region[0]+=change.dx;
      c.region[1]+=change.dy;
      if(m===group[0]&&change.detach)delete c.wall;
    }
  }
  return output;
}

// A probe is a local dependency check, never a completed room. Check
// only the affected group against the same protected paths and openings.
// The final room always goes back through the complete v1 pipeline.
function planner(input,intent,groups,lib,fixed,trace){
  const edits=new Map(),cursor=new Map();
  function advance(group,skipOriginal=false){
    const id=group[0].id,visible=group.map(m=>m.id);
    const candidates=moves(group[0]);
    let i=cursor.get(id)??Number(skipOriginal);
    for(;i<candidates.length&&i<64&&trace.probes.length<192;i++){
      const move=candidates[i],test=new Map();
      if(move.cost)test.set(id,move);
      const row={id,...move};
      trace.probes.push(row);
      const candidate=proposal(input,groups,test);
      const n=move.cost?runner.normalize(candidate.instruction,candidate.entry):{value:intent};
      if(!n.value){row.reject=n.findings[0].code;continue}
      const fit=runner.repair(n.value,lib,{visible,fixed,preferred:input.preferred,
        limit:Math.min(input.limit??500000,30000)});
      row.attempts=(fit.value?.attempts??fit.attempts??[]).length;
      if(!fit.value){
        row.reject=fit.findings[0].code;
        // A budget limit on the original request is not a geometry veto.
        if(!move.cost&&row.reject==='search-limit')return false;
        continue;
      }
      if(move.cost)edits.set(id,move);
      cursor.set(id,i+1);
      return true;
    }
    cursor.set(id,i);
    return false;
  }
  for(const group of groups)advance(group);
  return {
    edits,
    candidate:()=>proposal(input,groups,edits),
    retry(marker){
      const group=groups.find(g=>g.some(m=>m.id===marker));
      return !!group&&advance(group,true);
    }
  };
}
module.exports={flexibleGroups,supportRequest,planner};
