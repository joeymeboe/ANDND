'use strict';
const {front,inward,unitsPerSquare:step}=require('../../../../room-build/placement/coordinates.cjs');
const {footprint}=require('../../../../room-build/authoring/schema/footprint.cjs');
const {fit,conflict,walls,contains,center,compare}=require('../../../../room-build/placement/solver/fit.cjs');
const {patch}=require('../../../../room-build/placement/assembly/index.cjs');
const {clearance}=require('../../../../room-build/placement/clearance/index.cjs');
const {token}=require('../../../../room-build/assets/catalog/compile.cjs');
const aliases=new Map([['table-long','long-table'],['trunk','banded-trunk'],['bookcase','bookcase'],
  ['linen-shelf','blanket-shelf'],['wall-shelf','oak-shelf'],['open-shelf','study-open-shelf']]);
const shell=new Set(['stair','stairs','stair-transfer','platform','water','grille','balustrade','slab','door','opening','window','wall-panel','door-trim']);
const allowed=new Set(['id','kind','type','role','count','model','on','around','near','wall','facing','support',
  'parent','action','visibility','required','clearance','removable','relation','target']);
const asRole=o=>o.kind??o.type??o.role;
function requests(source,room,lib,report,e){
  const out=[],seen=new Set(),used=new Set();
  const refs=new Map();
  for(const [index,item] of source.objects.entries()){
    const o=typeof item==='string'?{kind:item}:item;
    const kind=o&&asRole(o),count=o?.count??1;
    if(!token(kind)||!Number.isSafeInteger(count)||count<1||count>64||e.requested+count>256||
       Object.keys(o).some(k=>!allowed.has(k))||o.id!==undefined&&!token(o.id)||
       o.required!==undefined&&typeof o.required!=='boolean'||
       o.removable!==undefined&&typeof o.removable!=='boolean'){
      report('invalid-request',index);e.missing++;continue;
    }
    e.requested+=count;
    if(shell.has(kind)){
      e.structural+=count;report('shell-feature',index);continue;
    }
    if(source.local&&kind==='padlock'&&source.objects.some(r=>r.kind==='chest')){
      // A wall-mounted lock cannot replace a working container latch.
      report('container-state',index);e.missing+=count;continue;
    }
    const relation=o.relation;
    let on=o.on??o.support?.parent,near=o.near,around=o.around;
    if(relation==='on')on=o.target??o.parent;
    else if(relation==='near')near=o.target??o.parent;
    else if(relation==='around')around=o.target??o.parent;
    else if(o.parent)on=o.parent;
    const support=on?'top':o.support;
    if(relation&&!['on','near','around'].includes(relation)||relation&&!on&&!near&&!around||
       [on,near,around].filter(Boolean).length>1||support==='top'&&!on||
       o.support?.surface&&o.support.surface!=='top'||on&&o.wall||
       o.wall!==undefined&&!front.includes(o.wall)||o.facing!==undefined&&!['any','inward',...front].includes(o.facing)||
       o.clearance!==undefined&&!['front','around','none'].includes(o.clearance)||
       o.visibility!==undefined&&!['when-visible','when-revealed'].includes(o.visibility)){
      report('invalid-relationship',index);e.missing+=count;continue;
    }
    const wanted=o.model??aliases.get(kind);
    const family=lib.catalog.models.filter(v=>(v.kind===kind||v.id===kind||aliases.get(kind)===v.id)&&
      (!wanted||v.id===wanted)&&(!support||v.support===support)&&(!o.wall||v.support!=='ceiling')&&
      (v.support!=='top'||on)&&!v.builtInArt);
    // Preserve explicit model pins. For a long table request, try a
    // shorter trestle only after the full-sized design fails placement.
    if(kind==='table-long'&&!o.model&&(!support||support==='floor')){
      family.push(...lib.catalog.models.filter(v=>v.kind==='table'&&v.support==='floor'&&
        v.id.startsWith('generated-table-')&&v.footprint[0]>=16&&v.footprint[1]>=7));
    }
    if(!family.length){
      report(lib.catalog.models.some(v=>v.kind===kind)?'unsupported-mount':'unknown-role',index);
      e.missing+=count;continue;
    }
    for(let j=0;j<count;j++){
      const base=o.id??kind;
      let id=count>1?base+'-'+(j+1):base;
      if(!o.id&&seen.has(id))id=base+'-item-'+(index+1);
      if(!token(id)||seen.has(id)){report('duplicate-object',index);e.missing++;continue}
      const action=o.action??null;
      const match=room.actions.filter(a=>action&&a.visual===true&&a.key===action&&
        ['inspect','take','check','signal','place'].includes(a.op));
      if(action!==null&&(!token(action)||match.length!==1||count>1||used.has(action)||o.required===false)||
          o.removable&&match[0]?.op!=='take'){
        report('unsafe-binding',index);e.missing++;continue;
      }
      if(action)used.add(action);
      seen.add(id);
      const r={id,index,role:kind,count,j,on,near,around,family,wall:o.wall,facing:o.facing,
        required:o.required??true,visibility:o.visibility??'when-visible',action,
        take:match[0]?.op==='take',clearance:action?'front':o.clearance??'none'};
      out.push(r);
      for(const key of new Set([id,base,kind])){
        if(!refs.has(key))refs.set(key,[]);
        refs.get(key).push(r);
      }
    }
  }
  for(const r of out){
    const target=r.on??r.around??r.near;
    if(!target)continue;
    const candidates=refs.get(target)??[];
    const p=candidates.length===1?candidates[0]:candidates.length===r.count?candidates[r.j]:null;
    if(!p||p===r||p.visibility==='when-revealed'&&r.visibility==='when-visible'||
      r.on&&(!p.required&&r.required||p.take)){
      report('unsupported-parent',r.index);r.invalid=true;continue;
    }
    r.parent=p;
    if(r.on)p.needsTop=true;
  }
  return out;
}
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const area=m=>m.footprint[0]*m.footprint[1];
const anchored=new Set(['hearth','cabinet','shelf','desk','wardrobe','stove','oven','bed','statue']);
const compact=new Set(['bed','wardrobe','chest','stove','chair','shelf']);
function rank(r,model){
  if(model.kind==='shelf'&&model.support==='floor'&&!r.family.every(m=>m.id===model.id)&&
    !model.id.startsWith('generated-')&&!model.id.startsWith('study-'))return 1000;
  return compact.has(model.kind)?area(model):-area(model);
}
function seat(base,r){
  const [x,y,w,d]=base.rect,along=w>=d?0:1;
  const sign=r.j%2?1:-1;
  const f=(Math.floor(r.j/2)+.5)/Math.ceil((r.count-r.j%2)/2);
  const target=along?[x+w/2+sign*(w/2+2),y+f*d]:[x+f*w,y+d/2+sign*(d/2+2)];
  const side=along?(sign<0?'west':'east'):(sign<0?'north':'south');
  const face=front[(front.indexOf(side)+2)%4];
  return {target,face,side};
}
function plan(room,rows,lib,report){
  const {outline}=room,{width,depth}=outline,mid=[width/2,depth/2];
  const mask=clearance(room),boundary=walls(outline);
  const inside=footprint({width,depth},outline,ok=>{if(!ok)throw Error('outside')});
  // The full bounding box has holes in many floor plans. Keep the compiler
  // region entirely on one actual floor island, including the approach.
  const cells=new Set();
  for(let y=0;y<depth;y+=step)for(let x=0;x<width;x+=step){
    try{inside([x,y,step,step]);cells.add(x+','+y)}catch{}
  }
  function permitted([x,y,w,h]){
    for(let i=Math.floor(x/step)*step;i<x+w;i+=step)for(let j=Math.floor(y/step)*step;j<y+h;j+=step)
      if(!cells.has(i+','+j))return false;
    return true;
  }
  const placed=[],choices=new Map();
  const solids=room.samples.filter(s=>s.solid).map(s=>s.point);
  let budget=2000000;
  const tick=()=>{if(--budget<0)throw Object.assign(Error('budget'),{finding:'population-budget'})};
  function select(r,parent){
    const mount=parent&&r.on?patch(parent,lib.get(parent.model),'top'):null;
    if(r.on&&!mount)return;
    const seatHint=r.around?seat(parent,r):null;
    // Give each setting the same longitudinal station as its chair.
    // The real support patch and collision test still bound every pose.
    const setting=mount&&r.role==='service-place'&&r.count>1?seat(parent,r):null;
    const target=mount?(setting?.target??center(mount.rect)):seatHint?.target??parent?.at??
       (solids.length&&r.family[0].kind==='table'?solids.reduce((a,b)=>a.map((v,i)=>v+b[i]/solids.length),[0,0]):mid);
    const sorted=r.family.filter(v=>!r.needsTop||v.surfaces.length)
      .sort((a,b)=>rank(r,a)-rank(r,b)||compare(a.id,b.id));
    for(const model of sorted){
      const {kind,support}=model,ceiling=support==='ceiling',wall=support==='wall';
      const sides=r.wall?[r.wall]:wall||anchored.has(kind)?[...front,...(wall||kind==='hearth'?[]:[null])]:[null];
      const env={catalog:{models:[model]},mask,boundary,mid,ceiling:18,tick};
      const z=mount?mount.z:ceiling?18-model.height:wall?
        ['portrait','shield'].includes(kind)?6:Math.min(11,18-model.height):0;
      if(ceiling&&z<10)continue;
      const layer=kind==='rug'&&model.size[2]<=.25?'rug':mount||z>=10?'high':'floor';
      const poses=[];
      for(const side of sides){
        const region=mount?mount.rect:[0,0,width,depth];
        const marker={...r,kind,support,region,wall:side,facing:r.facing??seatHint?.face??'inward'};
        const options=fit(marker,env,{target,allow:()=>true,base:()=>z,layer:()=>layer,
          parent:r.on?parent.id:null,basePose:r.action&&mount&&parent.layer==='floor'?parent:null,
          accept:p=>permitted(p.rect)&&p.access.every(permitted)&&(!mount||contains(mount.rect,p.rect))});
        for(const p of options.poses){
          if(placed.some(q=>conflict(p,q)))continue;
          if(seatHint){
            const [nx,ny]=inward[seatHint.side],i=nx?0:1;
            const gap=(parent.at[i]-p.at[i])*(nx||ny)-(parent.rect[i+2]+p.rect[i+2])/2;
            if(gap<0||gap>3||Math.abs(target[1-i]-p.at[1-i])>4)continue;
          }
          poses.push({p,score:dist(p.at,target)+(side||!anchored.has(kind)?0:width+depth)});
          // Fit already sorts each wall by distance and inward facing.
          break;
        }
      }
      const p=poses.sort((a,b)=>a.score-b.score)[0]?.p;
      if(p)return p;
    }
  }
  // Resolve supports before accessories. Hidden requests cannot move
  // visible scenery. No discretionary object can displace a mandatory one.
  const pending=new Set(rows.filter(r=>!r.invalid));
  const priority=r=>[Number(r.visibility==='when-revealed'),Number(!r.required),
    Number(!r.needsTop),Number(!r.around),Number(!r.action),-Math.max(...r.family.map(area)),r.index,r.j];
  while(pending.size){
    const ready=[...pending].filter(r=>!pending.has(r.parent)).sort((a,b)=>{
      const x=priority(a),y=priority(b);
      for(let i=0;i<x.length;i++)if(x[i]!==y[i])return x[i]-y[i];
      return 0;
    });
    if(!ready.length){for(const r of pending)report('cyclic-support',r.index);break}
    const r=ready[0],parent=choices.get(r.parent);
    pending.delete(r);
    if(r.parent&&!parent){report('parent-not-fitted',r.index);continue}
    let p=select(r,parent);
    if(!p&&r.around&&r.count===1&&!r.facing&&!r.wall){
      // A lone bench can face either long edge. Never mirror fixed requests.
      p=select({...r,j:1,count:2},parent);
    }
    if(!p){report('no-safe-fit',r.index);continue}
    placed.push(p);choices.set(r,p);
  }
  return choices;
}
module.exports={requests,plan};
