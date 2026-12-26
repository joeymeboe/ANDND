'use strict';
// Build-time only. The party, permissions and actual command names belong to
// the shared reader. A note can identify a target for an authored inspection.
const {parse}=require('../brief.cjs');
const {inspections}=require('./actions.cjs');
const {plain}=require('../../runner/brief/index.cjs');
const {requests}=require('../../v2/generate/contents/plan.cjs');
const {pin}=require('../../v2/generate/contents/source.cjs');
const {unitsPerSquare:U}=require('../../../room-build/placement/coordinates.cjs');
const {fit,conflict,center,contains,walls}=require('../../../room-build/placement/solver/fit.cjs');
const {patch}=require('../../../room-build/placement/assembly/index.cjs');

function check(ok,why,line){
  if(!ok)throw Error('Interior inventory · '+why+(line?' · line '+line:''));
}
const alias=new Map([['candle','taper'],['lamp','oil-lamp']]);
const seats=new Set(['chair','stool']);
function read(site,level){
  const input=site.inventory;
  plain(input);
  check(input&&typeof input==='object'&&!Array.isArray(input)&&
    Object.keys(input).every(k=>k==='notes'||k==='host')&&
    typeof input.notes==='string'&&input.notes.trim(),'expected notes');
  check(site.furnish===undefined&&site.recipe===undefined,'competing recipe');
  const lines=input.notes.split(/\r?\n/);
  // The site already supplies one attribution, location and level. Never let
  // text silently start a second room, overwrite the floor or add a grant.
  check(!lines.some(t=>/^\s*(?:floor|room)\s+[\w-]+\s*(?:[.:]|$)/i.test(t)),'foreign heading');
  const source=pin([site.anchor,level,input]);
  const brief=parse([{doc:source,page:1,floor:String(level),hash:source,
    lines:['Room site',...lines].map(text=>({text}))}]);
  const line=row=>brief.evidence.find(v=>v.id===row.source)?.line-1;
  for(const o of brief.obligations){
    check(o.status!=='held',o.reason,line(o));
    check(!o.details?.length,'unsupported modifier',line(o));
    check(['object','reference','absence','action','clearance'].includes(o.type),'unsupported '+o.type,line(o));
    // The existing salon draws threshold rugs, windows, wall trim and sconces.
    // Their presence or absence is outside furnishing authority.
    check(!['rug','wall','door','window','stairs','opening'].includes(o.kind),'shell feature',line(o));
    if(o.type==='clearance')check(/^(keep|leave|reserve) (the |a |an )?(5[ -]foot )?aisle( clear)?$/.test(o.clause),
      'unsupported clearance',line(o));
  }
  check(!brief.holds.length&&brief.regions.length===1&&brief.objects.length,'incomplete inventory');
  const {targets:inspected,events}=inspections(site,level,brief,check);
  const object=id=>brief.objects.find(o=>o.id===id);
  const targets=brief.objects.filter(o=>o.kind===input.host);
  const hasActions=!!site.actions?.length;
  check(hasActions?targets.length===1:input.host===undefined,'ambiguous or missing interaction host');
  const host=targets[0]?.id;
  check(!hasActions||Array.isArray(site.actions)&&site.actions.length===1&&!inspected.has(host),
    'one separate host per interaction required');
  const reserved=id=>id===host||inspected.has(id);
  const sourceRows=brief.objects.map(o=>{
    const related=o.on||o.near||o.around;
    check(!related||!reserved(o.id),'target must own a floor footprint',line(o));
    if(o.around||o.near){
      const owner=object(related);
      check(seats.has(o.kind)&&['table','desk'].includes(owner.kind)&&
        !reserved(owner.id),'unsupported seating or blocked target',line(o));
    }
    if(related){
      const parent=object(related);
      check(!parent.on&&!parent.around&&!parent.near,'nested or cyclic support',line(o));
    }
    return {id:o.id,kind:alias.get(o.kind)??o.kind,support:o.on?'top':'floor',
      ...(o.on&&{on:o.on}),...(o.around&&{around:o.around}),...(o.near&&{near:o.near})};
  });
  const lib=require('../../../room-build/assets/accessories/index.cjs').open();
  const rows=requests({objects:sourceRows},{actions:[]},lib,
    (code,i)=>check(false,code,line(brief.objects[i])),{requested:0,missing:0,structural:0});
  const groups=rows.filter(r=>!r.parent).map(root=>{
    const children=rows.filter(r=>r.parent===root);
    const options=layouts(root,children,lib);
    check(options.length,'no measured support or seat fit',line(object(root.id)));
    return {root,options,inspect:inspected.has(root.id),host:root.id===host,line:line(object(root.id))};
  });
  return {brief,groups,source,line,events,aisle:brief.obligations.some(o=>o.type==='clearance')};
}

// Group in the base model's frame. Fit tops on the actual mounting patch,
// then reserve the union on the movement grid. No scaling to force a fit.
function layouts(root,children,lib){
  const result=[],seating=children.filter(r=>!r.on),tops=children.filter(r=>r.on);
  const preferred=root.role==='table'&&seating.length?'long-table':
    ({bed:'turned-bed',cabinet:'cabinet-tall',shelf:'bookcase',table:'table-normal'})[root.role];
  const ordered=[...root.family].sort((a,b)=>Number(b.id===preferred)-Number(a.id===preferred));
  for(const m of ordered){
    const poses=[];
    function put(row,model,at,turn){
      const q=lib.pose(model.id,at,turn);
      const pose={id:row.id,model:model.id,at,turn,rect:q.region,height:model.height,
        layer:row.on?'high':'floor',access:[]};
      if(poses.some(other=>conflict(other,pose)))return false;
      poses.push(pose);
      return true;
    }
    if(!put(root,m,[0,0,0],0))continue;
    const [w,h]=m.footprint;
    // Preserve the number on each side. Face chairs toward the support.
    // A single desk chair sits on the front, never behind the work surface.
    const seated=seating.every((r,i)=>{
      const side=i%2?-1:1,n=Math.ceil((seating.length-i%2)/2);
      const x=Math.round(2*w*((Math.floor(i/2)+.5)/n-.5))/2;
      return r.family.some(v=>Math.abs(x)+v.footprint[0]/2<=w/2&&
        put(r,v,[x,side*((h+v.footprint[1])/2+1),0],side>0?2:0));
    });
    if(!seated)continue;
    const surface=patch(poses[0],m,'top');
    if(tops.length&&!surface)continue;
    // Keep the support at positive local coordinates for the existing solver.
    const placed=tops.every((r,i)=>{
      const [x,y,u,v]=surface.rect;
      const region=[0,0,u,v];
      const env={catalog:{models:r.family},ceiling:18,mid:center(region),tick(){},
        boundary:walls({width:u,depth:v,loops:[[[0,0],[u,0],[u,v],[0,v]]]}),
        mask:{why:()=>null}};
      const target=[(i+.5)*u/tops.length,v/2];
      const choices=fit({...r,kind:r.role,support:'top',region},env,{
        target,allow:()=>true,base:()=>surface.z,layer:()=>'high',
        accept:p=>contains(region,p.rect)&&[x+p.at[0],y+p.at[1]].every(z=>Number.isInteger(2*z))});
      return choices.poses.some(p=>put(r,lib.get(p.model),[p.at[0]+x,p.at[1]+y,surface.z],p.turn));
    });
    if(!placed)continue;
    const lo=[0,1].map(k=>Math.min(...poses.map(p=>p.rect[k])));
    const hi=[0,1].map(k=>Math.max(...poses.map(p=>p.rect[k]+p.rect[k+2])));
    const dims=lo.map((v,k)=>Math.ceil((hi[k]-v)/U));
    const pivot=lo.map((v,k)=>(v+hi[k])/2);
    const pieces=poses.map(p=>[p.model,p.at[0]-pivot[0],p.at[1]-pivot[1],p.at[2],p.turn]);
    result.push({dims,pieces,ids:poses.map(p=>p.id)});
  }
  return result;
}
module.exports={check,read};
