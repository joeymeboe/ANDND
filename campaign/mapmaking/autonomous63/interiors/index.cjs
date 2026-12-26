'use strict';
// Translate supported requests into the ordinary interior planner's exact
// NW offsets. The same door, checks, action IDs and alias handling run next.
const {check,read}=require('./groups.cjs');
const {compare}=require('../brief.cjs');
const {pin}=require('../../v2/generate/contents/source.cjs');
const {front}=require('../../../room-build/placement/coordinates.cjs');
const {rotate,size}=require('../../../room-build/placement/solver/fit.cjs');

// Search in the same doorway frame for every orientation. Only the search
// uses that frame. The planner, actions and renderer retain native addresses.
function doorway(native){
  const compass=front.map(name=>name[0].toUpperCase());
  const turn=compass.indexOf(native.face);
  const [w,h]=native.size,[u,v]=rotate([0,1,0],turn);
  const x0=u<0||v<0?w-1:0,y0=u>0||v<0?h-1:0;
  const point=(x,y)=>[x0+x*v+y*u,y0-x*u+y*v];
  const [width,height]=size(native.size,turn);
  const rows=Array.from({length:height},(_,j)=>Array.from({length:width},(_,i)=>{
    const [x,y]=point(i,j);
    return native.rows[y][x];
  }).join(''));
  const [x,y]=native.door,door=[(x-x0)*v-(y-y0)*u,height-1];
  const survey={size:[width,height],door,rows,area:native.area};
  function restore({x,y,w,h,face}){
    const [a,b]=point(x,y),[c,d]=point(x+w-1,y+h-1);
    return {inset:[Math.min(a,c),Math.min(b,d)],size:size([w,h],turn),
      face:compass[(compass.indexOf(face)+turn)%4]};
  }
  return {survey,restore};
}
function generate(site,level,paths,native){
  const {brief,source,groups,line,aisle,events}=read(site,level);
  const frame=native?.face?doorway(native):null,survey=frame?.survey??native;
  const [width,depth]=survey?.size??site.size;
  // Match the registration envelope and the salon's automatic threshold rug.
  check(width<=512&&depth<=512,'outside registration bounds');
  check(survey||depth>=4&&width>=(level?4:3),'threshold textile exceeds floor');
  const door=survey?.door??[Math.floor(width/2),depth-1],stair=[door[0],0],spawn=level?stair:door;
  const grid=survey?survey.rows.map(row=>[...row]):Array.from({length:depth},()=>Array(width).fill('.'));
  const locked=new Set([String(spawn)]);
  if(survey)locked.add(String([door[0],depth-2]));
  if(site.upper)locked.add(String(stair));
  if(aisle)for(let y=0;y<depth;y++){
    check(grid[y][door[0]]==='.', 'requested aisle crosses absent floor');
    locked.add([door[0],y].join());
  }
  const area=([w,h])=>w*h;
  const ordered=groups.slice().sort((a,b)=>area(b.options[0].dims)-area(a.options[0].dims)||
    Number(b.inspect||b.host)-Number(a.inspect||a.host));
  const minimum=Array(ordered.length+1).fill(0);
  for(let i=ordered.length-1;i>=0;i--)
    minimum[i]=minimum[i+1]+Math.min(...ordered[i].options.map(o=>area(o.dims)));
  const chosen=new Map(),clear=(x,y)=>grid[y]?.[x]==='.'&&!locked.has(x+','+y);
  let tried=0,backtracks=0,deepest=0;

  function* candidates(group){
    const table=group.root.role==='table';
    const seen=new Set();
    for(const option of group.options){
      // Two stock variants with the same grid envelope have identical
      // movement constraints. Preserve the first measured design.
      const key=String(option.dims);
      if(seen.has(key))continue;
      seen.add(key);
      const ranked=[];
      for(let turn=0;turn<4;turn++){
        const [w,h]=size(option.dims,turn),face=front[turn][0].toUpperCase();
        const [dx,dy]=rotate([0,1,0],turn);
        for(let y=0;y<=depth-h;y++)for(let x=0;x<=width-w;x++){
          const at=group.inspect||group.host?
            [x+(dx<0?-1:dx?w:Math.floor(w/2)),y+(dy<0?-1:dy?h:Math.floor(h/2))]:null;
          if(at&&!clear(...at))continue;
          let available=true;
          for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)if(!clear(i,j))available=false;
          if(!available)continue;
          const u=width/2-x-w/2,v=depth/2-y-h/2;
          let wall=[y,width-x-w,depth-y-h,x][turn];
          // Seat cabinets against full measured runs, including recesses.
          if(survey&&wall){
            let flush=true;
            for(let n=0;n<(dx?h:w);n++){
              const bx=dx<0?x+w:dx?x-1:x+n,by=dy<0?y+h:dy?y-1:y+n;
              if(survey.rows[by]?.[bx]==='.'){flush=false;break}
            }
            if(flush)wall=0;
          }
          let crowding=0;
          for(const q of chosen.values()){
            const gap=Math.hypot(Math.max(0,x-q.x-q.w,q.x-x-w),Math.max(0,y-q.y-q.h,q.y-y-h));
            crowding+=4/(1+gap);
          }
          // Favor groups near the center, cabinetry at the perimeter facing
          // inward and the clear carpet leading away from a landing.
          const carpet=x<=door[0]&&x+w>door[0]&&(level||y+h>depth-3);
          const balance=Math.abs(dx?v:u);
          const cost=(table?Math.hypot(u,v):wall*4+balance*.24)+crowding+(carpet?6:0);
          ranked.push({cost,x,y,w,h,at,face,option});
        }
      }
      ranked.sort((a,b)=>a.cost-b.cost);
      const equivalent=new Set();
      for(const p of ranked){
        const key=[p.x,p.y,p.w,p.h,p.at].join();
        if(!equivalent.has(key)){equivalent.add(key);yield p}
      }
    }
  }
  function fit(i,free){
    if(free<Math.max(minimum[i]+2,minimum[i]+locked.size))return false;
    if(i===ordered.length){
      const [x,y]=spawn;
      return [[1,0],[-1,0],[0,1],[0,-1]].some(([u,v])=>grid[y+v]?.[x+u]==='.')&&
        paths(grid,spawn).size===free;
    }
    deepest=Math.max(i,deepest);
    const g=ordered[i];
    for(const p of candidates(g)){
      check(++tried<=500000,'search budget exhausted',g.line);
      const {x,y,w,h,at}=p;
      for(let j=y;j<y+h;j++)grid[j].fill('#',x,x+w);
      if(at)locked.add(String(at));
      chosen.set(g,p);
      if(fit(i+1,free-w*h))return true;
      chosen.delete(g);
      if(at)locked.delete(String(at));
      for(let j=y;j<y+h;j++)grid[j].fill('.',x,x+w);
      backtracks++;
    }
    return false;
  }
  check(fit(0,survey?.area??width*depth),'no connected fit with clear approaches',ordered[deepest].line);
  const furnish=[],bundles=[],delivered=[];
  for(const g of groups){
    const {option,x,y,w,h,face}=chosen.get(g);
    const pose=frame?frame.restore(chosen.get(g)):{inset:[x,y],size:[w,h],face};
    furnish.push({kind:'catalog',zone:'NW',...pose,host:g.host,inspect:g.inspect});
    bundles.push(option.pieces);
    for(const id of option.ids)delivered.push(brief.objects.find(o=>o.id===id));
  }
  const diff=compare(brief,delivered);
  check(!diff.missing.length&&!diff.extra.length,'inventory mismatch');
  const assignments=groups.flatMap((g,i)=>chosen.get(g).option.ids.map((id,j)=>{
    const obj=brief.objects.find(o=>o.id===id);
    return {line:line(obj),id,kind:obj.kind,group:i,model:bundles[i][j][0]};
  }));
  const inspections=events?.map(({owner,...event})=>{
    const group=groups.findIndex(g=>g.root.id===owner&&g.inspect);
    check(group>=0,'unplaced inspection target');
    return {...event,group};
  });
  const parts=inspections?[source,furnish,bundles,inspections]:[source,furnish,bundles];
  if(frame)parts.push([native.rows,native.door,native.face]);
  else if(survey)parts.push([survey.rows,door]);
  const digest=pin(parts);
  return {furnish,bundles,inspections,report:{source,assignments,tried,backtracks,aisle,
    requested:brief.objects.length,delivered:delivered.length,digest,
    ...(inspections&&{targets:inspections.map(({id,group,requires})=>({id,group,requires}))})}};
}
module.exports={generate};
