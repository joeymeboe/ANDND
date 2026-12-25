'use strict';
// A survey supplies the facade, not the floor plan. Estimate extents in its
// street-facing orientation, and allow authored dimensions to supersede it.
const recipes=require('./roles.json');
function estimate(base,world,sites){
  const result=new Map();
  if(!world)return result;
  const {surveys,fittings}=require('../world72/source.cjs').resolve(base,world);
  for(const s of surveys)for(const a of s.source.actions||[]){
    const id=s.bindings?.[a.id],site=sites.find(t=>t.anchor===id);
    if(!site||site.size)continue;
    const [floor,y,x]=a.at;
    const rows=fittings.filter(r=>r.map===s.id&&r.floor===floor);
    const candidates=require('../world72/presentation.cjs').groups(rows)
      .filter(o=>o.kind==='building'&&o.role===(site.facade||site.role));
    const options=[];
    for(const o of candidates){
      const dx=Math.max(o.x-x,x-o.x-o.w+1,0),dy=Math.max(o.y-y,y-o.y-o.h+1,0);
      if((dx===0)!==(dy===0))options.push({distance:dx+dy,size:dx?[o.h,o.w]:[o.w,o.h]});
    }
    options.sort((a,b)=>a.distance-b.distance);
    if(options.length&&options[0].distance!==options[1]?.distance)result.set(id,options[0].size);
  }
  return result;
}
function intent(site,footprint){
  const key=site.recipe||site.role;
  const recipe=Object.hasOwn(recipes,key)?recipes[key]:undefined;
  const size=site.size??footprint??recipe?.size;
  const furnish=site.furnish??recipe?.furnish;
  if(!furnish||!Array.isArray(furnish))throw Error('Interior · missing recipe '+key);
  if(site.actions&&(!Array.isArray(site.actions)||furnish.filter(f=>f.host).length!==1))
    throw Error('Interior · missing interaction host');
  return {...site,size,furnish:furnish.map(f=>f.host&&site.actions?{...f,actions:site.actions}:f),
    fit:!site.furnish,dimensions:site.size?'authored':footprint?'estimated from facade':'role default'};
}
function place(grid,reserved,f,target,fit,direction,connected){
  const [w,h]=f.size,[u,v]=direction,[tx,ty]=target;
  const width=grid[0].length,height=grid.length;
  // Search Manhattan rings in deterministic reading order. Do not move
  // explicitly specified furniture. Preserve the approach and each exit.
  const reach=Math.max(Math.abs(tx),Math.abs(width-w-tx))+Math.max(Math.abs(ty),Math.abs(height-h-ty));
  for(let r=0;r<=(fit?reach:0);r++)for(let y=Math.max(ty-r,0);y<=Math.min(height-h,ty+r);y++){
    const dx=r-Math.abs(y-ty);
    for(const x of dx?[tx-dx,tx+dx]:[tx]){
      if(x<0||x+w>width)continue;
      const at=[x+(u<0?-1:u?w:Math.floor(w/2)),y+(v<0?-1:v?h:Math.floor(h/2))];
      const offer=f.inspect||f.actions?.length;
      if(offer&&(grid[at[1]]?.[at[0]]!=='.'||reserved.has(String(at))))continue;
      let clear=true;
      for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)
        if(grid[j][i]!=='.'||reserved.has(i+','+j))clear=false;
      if(!clear)continue;
      for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)grid[j][i]='#';
      if(fit&&!connected()){
        for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)grid[j][i]='.';
        continue;
      }
      if(offer)reserved.add(String(at));
      return {x,y,at,moved:r>0};
    }
  }
  throw Error('Interior · no connected footprint with clear approach for '+f.kind+' in '+width+'×'+height);
}
module.exports={estimate,intent,place};
