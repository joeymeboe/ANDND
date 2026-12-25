'use strict';
// Authoring only. The flat-room envelope is in five-foot squares. Solver
// rectangles, measurements and fixed neighbor poses are in half feet.
const {generatorInput}=require('./brief.cjs');
const {read,pin}=require('../v2/generate/contents/source.cjs');
const {requests}=require('../v2/generate/contents/plan.cjs');
const stock=require('../v2/generate/contents/stock.cjs');
const detail=require('../stock/details/index.cjs');
const {make}=require('../../room-build/assets/models/parts.cjs');
const {withDetail}=require('../../room-build/assets/models/finish.cjs');
const {fromModels}=require('../../room-build/assets/catalog/index.cjs');
const {fit:poses,conflict,contains,center,walls}=require('../../room-build/placement/solver/fit.cjs');
const {patch}=require('../../room-build/placement/assembly/index.cjs');
const {overlaps}=require('../../room-build/placement/clearance/index.cjs');
const {unitsPerSquare:step,front}=require('../../room-build/placement/coordinates.cjs');

let catalog;
function library(){
  if(catalog)return catalog;
  const base=stock.open();
  // Single objects, since the ordinary stock groups would change counts.
  const single=(kind,draw)=>withDetail(make('single-'+kind,kind,'top',draw,[],
    {source:{type:'original',design:'single-1'}}));
  const extra=fromModels([
    single('cup',({lathe})=>lathe(0,0,0,.31,.86,'brass',.46)),
    single('book',({box})=>{
      box(0,0,0,2,1,.3,'parchment');
      for(const z of [0,.3])box(0,0,z,2,1,.05,'wine');
    }),
    ...['chest','box'].map(k=>detail.build(k,{state:{lid:'open'}}).model)
  ]);
  const ids=new Set(extra.catalog.models.map(m=>m.id));
  catalog={catalog:{models:[...base.catalog.models,...extra.catalog.models],
    revision:pin([base.catalog.revision,extra.catalog.revision])},
    get:id=>(ids.has(id)?extra:base).get(id),
    pose:(id,...args)=>(ids.has(id)?extra:base).pose(id,...args),
    piece:(id,...args)=>(ids.has(id)?extra:base).piece(id,...args)};
  return catalog;
}

// A two-unit-wide swept square, matching the V2 center/path clearance.
// Every named landing and access strip must meet the same free component.
function routes(w,d,cut,placed,reserved){
  const solids=[...cut,...placed.filter(p=>p.layer==='floor').map(p=>p.rect)];
  const targets=[...reserved,...placed.flatMap(p=>p.access)];
  const seen=new Uint8Array(w*d),queue=[];
  function visit(x,y){
    const i=y*w+x;
    if(x<1||y<1||x>=w||y>=d||seen[i])return;
    const box=[x-1,y-1,2,2];
    if(solids.some(r=>overlaps(r,box)))return;
    seen[i]=1;queue.push([x,y]);
  }
  if(reserved.length)visit(...center(reserved[0]));
  else for(let y=1;y<d&&!queue.length;y++)for(let x=1;x<w&&!queue.length;x++)visit(x,y);
  for(const [x,y] of queue){
    visit(x+1,y);visit(x-1,y);visit(x,y+1);visit(x,y-1);
  }
  const points=targets.map((r,i)=>{
    if(i>=reserved.length)return queue.find(([x,y])=>contains(r,[x-.5,y-.5,1,1]))??null;
    const [x,y]=center(r);
    return seen[y*w+x]?[x,y]:null;
  });
  return {reachable:queue.length>0&&points.every(Boolean),points,count:queue.length};
}
const aliases={barrel:'cask',candle:'taper',lamp:'oil-lamp'};
const preferred=['cabinet-tall','cabinet-tall-shallow','table-normal','chair','small-chest'];
const rank=m=>preferred.includes(m.id)?preferred.indexOf(m.id):preferred.length;
const gap=(a,b,i)=>Math.max(0,a[i]-b[i]-b[i+2],b[i]-a[i]-a[i+2]);
function close(p,parent,around){
  const a=p.rect,b=parent.rect;
  const dx=gap(a,b,0),dy=gap(a,b,1);
  if(!around)return Math.hypot(dx,dy)<=5;
  const axis=p.turn%2?0:1,cross=1-axis;
  return dx+dy<=3&&gap(a,b,cross)===0&&
    Math.abs(p.at[cross]-parent.at[cross])<b[cross+2]/2&&
    (parent.at[axis]-p.at[axis])*(p.turn===0||p.turn===3?1:-1)>0;
}

function fit(brief,region,options){
  const {width,depth,cutouts=[],reserved=[],neighbors=[],specs={}}=options;
  const w=width*step,d=depth*step;
  const holds=[],placements=[],attempts=[],routesLog={};
  const neighborPins={before:pin(neighbors)};
  const context=generatorInput(brief,region);
  const source=read(region,region,context);
  const requested=source.objects.map(o=>o.id);
  function receipt(){
    neighborPins.after=pin(neighbors);
    const result={region:region.id,sourcePin:source.sourcePin,geometry:pin(options),holds,placements,
      omissions:requested.filter(id=>!placements.some(p=>p.id===id)),routes:routesLog,neighborPins,attempts,
      unitsPerSquare:step,permissions:[]};
    return {...result,digest:pin(result)};
  }
  const invalid=reason=>{holds.push(reason);return receipt()};
  const cell=([x,y])=>[x*step,y*step,step,step];
  const bounds=[0,0,w,d];
  if(![width,depth].every(n=>Number.isInteger(n)&&n>0&&n<=32)||
     [...reserved,...cutouts].some(p=>!Array.isArray(p)||p.length!==2||!p.every(Number.isInteger)||!contains(bounds,cell(p))))
    return invalid('unsupported flat bounds');
  const cut=cutouts.map(cell),free=reserved.map(cell);
  const fixed=neighbors.map(p=>({...p,layer:'floor',access:p.access??[]}));
  const validRect=r=>Array.isArray(r)&&r.length===4&&r.every(Number.isFinite)&&r[2]>0&&r[3]>0;
  if(fixed.some(p=>!validRect(p.rect)||!p.access.every(validRect)))return invalid('invalid neighbor');
  if(fixed.some(p=>free.some(r=>overlaps(r,p.rect)))||cut.some(c=>free.some(r=>overlaps(c,r))))
    return invalid('reserved square obstructed');
  routesLog.before=routesLog.after=routes(w,d,cut,fixed,free);
  if(!routesLog.before.reachable)return invalid('disconnected approaches');
  if(Object.keys(specs).some(id=>!requested.includes(id)))return invalid('unknown specification');
  const scoped=x=>['doc','room','floor','variant'].every(k=>x[k]===region[k]);
  for(const o of [region,...brief.obligations.filter(scoped)])if(o.status==='held')holds.push(o.reason+' '+o.id);
  if(!requested.length||holds.length)return receipt();
  const lib=library(),spec=id=>specs[id]??{};
  source.objects=source.objects.map(o=>{
    const {wall,model,state,shape,max}=spec(o.id);
    const details=brief.objects.find(x=>x.id===o.id)?.details??[];
    if(details.includes('round'))holds.push('unsupported shape '+o.id);
    if(shape!==undefined&&shape!=='rectangular')holds.push('unsupported shape '+o.id);
    if(max!==undefined&&(!Array.isArray(max)||max.length!==3||!max.every(n=>Number.isFinite(n)&&n>0)))
      holds.push('invalid measurement '+o.id);
    if(state!==undefined&&(!['chest','box'].includes(o.kind)||!['open','closed'].includes(state)))
      holds.push('unsupported state '+o.id);
    return {...o,kind:Object.hasOwn(aliases,o.kind)?aliases[o.kind]:o.kind,...wall!==undefined&&{wall},...model!==undefined&&{model}};
  });
  if(holds.length)return receipt();
  const rows=requests(source,{actions:[]},lib,(code,i)=>holds.push(code+' '+requested[i]),
    {requested:0,missing:0,structural:0});
  if(holds.length)return receipt();
  const boundary=walls({width:w,depth:d,loops:[[[0,0],[w,0],[w,d],[0,d]]]});
  const mask={permits:()=>true,why:rect=>cut.some(r=>overlaps(r,rect))?'cutout':
    free.some(r=>overlaps(r,rect))?'reserved':fixed.some(p=>[p.rect,...p.access].some(r=>overlaps(r,rect)))?'neighbor':null};
  const mid=[w/2,d/2];
  const placed=[];
  function* candidates(r,parent,tick,errors){
    const {state,max}=spec(r.id);
    const mount=r.on&&patch(parent,lib.get(parent.model),'top');
    if(r.on&&!mount){errors.add('missing support');return}
    for(const m of [...r.family].sort((a,b)=>rank(a)-rank(b))){
      if(state&&!m.id.includes('-'+state+'-'))continue;
      if(r.needsTop&&!m.surfaces.some(s=>s.id==='top'))continue;
      const size=[...m.footprint,m.height];
      if(max&&size.some((n,i)=>n>max[i])){
        attempts.push({id:r.id,model:m.id,size,reason:'measurement'});errors.add('measurement');continue;
      }
      const wall=m.support==='wall';
      const z=mount?mount.z:wall?Math.min(6,18-m.height):m.support==='ceiling'?18-m.height:0;
      const layer=m.kind==='rug'&&m.size[2]<=.25?'rug':mount||z>=10?'high':'floor';
      const sides=r.wall?[r.wall]:wall?front:[null];
      for(const side of sides){
        const result=poses({...r,kind:m.kind,support:m.support,region:mount?mount.rect:bounds,
          facing:'inward',wall:side},{mid,ceiling:18,boundary,mask,catalog:{models:[m]},tick},
          {allow:()=>true,base:()=>z,layer:()=>layer,target:mount?center(mount.rect):parent?.at??mid,
           parent:r.on??null,basePose:mount&&r.clearance==='front'?parent:null,
           accept:p=>Number.isInteger(p.at[2])&&p.at.every(v=>Number.isInteger(v*2))&&
             !placed.some(q=>conflict(p,q))&&(!mount||contains(mount.rect,p.rect))&&
             (!parent||mount||close(p,parent,r.around))&&p.access.every(a=>!mask.why(a))});
        if(!result.poses.length){
          attempts.push({id:r.id,model:m.id,wall:side,reasons:result.reasons});
          for(const why of result.reasons)errors.add(why);
        }
        for(const p of result.poses.slice(0,24))yield {...p,size,revision:m.revision,support:m.support,
          ...state&&{state},...mount&&{mount}};
      }
    }
  }
  // Freeze earlier groups. Only the current root and its dependents may move.
  const done=new Set();
  for(const root of rows.filter(r=>!r.parent&&!r.invalid).sort((a,b)=>Number(b.needsTop)-Number(a.needsTop))){
    const group=[root],errors=new Set();
    for(const parent of group)group.push(...rows.filter(r=>r.parent===parent&&!r.invalid));
    const before=placed.length;
    let budget=500000,trials=0;
    const tick=()=>{if(--budget<0)throw Error('fit budget')};
    function search(index){
      if(index===group.length){
        const after=routes(w,d,cut,[...fixed,...placed],free);
        if(!after.reachable){errors.add('blocked approach');return false}
        routesLog.after=after;return true;
      }
      const row=group[index],parent=placed.find(p=>p.id===row.parent?.id);
      for(const p of candidates(row,parent,tick,errors)){
        if(++trials>512)throw Error('fit budget');
        placed.push(p);
        if(search(index+1))return true;
        placed.pop();
      }
      return false;
    }
    let ok=false;
    try{ok=search(0)}catch(e){if(e.message!=='fit budget')throw e;errors.add(e.message)}
    if(!ok){
      placed.length=before;
      holds.push('group '+root.id+' '+([...errors].join(', ')||'unsupported model'));
    }
    attempts.push({group:root.id,ok,trials});
    for(const r of group)done.add(r);
  }
  for(const r of rows)if(!done.has(r))holds.push('unresolved support '+r.id);
  for(const p of placed){
    const source=brief.objects.find(x=>x.id===p.id);
    const pose=lib.pose(p.model,p.at,p.turn);
    placements.push({...p,anchors:pose.anchors,kind:source.kind,modelKind:p.kind,details:source.details??[],
      doc:source.doc,room:source.room,variant:source.variant,floor:source.floor});
  }
  return receipt();
}
module.exports={fit,library};
