'use strict';
const unified=require('../../mapmaking/v2/unified/index.cjs');
const {problem}=require('../../compiler64/validate.cjs');

// V2 addresses are [floor,row,column]. Keep native sheet dimensions, including
// empty margins. #66 can walk freely between adjacent dots within one grid.
function survey(id,text){
  const plan=JSON.parse(text), built=unified.compile(plan);
  if(!built.ok||built.report.waived.length)problem(id,'invalid or waived survey geometry');
  for(const k of ['inventory','occupants','sealed'])if(plan[k]?.length)problem(id+'.'+k,'requires explicit adaptation');
  const {geo}=built, cells=new Map(), native=new Map(), rooms=[], links=[];
  for(const place of Object.values(geo.places)){
    const f=plan.floors.find(f=>f.id===place.floor), h=f.rows.length,w=f.rows[0].length;
    for(const {at:[layer,i,j],solid} of place.cells){
      if(solid)problem(id,'solid furniture needs reviewed geometry');
      const [x,y]=[[w-1-j,i],[i,j],[j,h-1-i],[w-1-i,h-1-j]][(f.rotation||0)/90];
      const c={x,y,f,neighbors:new Set()};
      cells.set(String([layer,i,j]),c);
      native.set(String([f.id,y,x]),c);
    }
  }
  const endpoints=geo.edges.map(e=>{
    const a=cells.get(String(e.at)), b=cells.get(String(e.landing));
    if(!e.gate)a.neighbors.add(b);
    return {a,b,e};
  });
  // Partition by ungated movement. If a wall can be walked around, split
  // the component further at that seam to prevent walking through the wall.
  for(const start of native.values()){
    if(start.room)continue;
    const group=new Set([start]);
    for(const c of group)for(const n of c.neighbors){
      if(!n.neighbors.has(c)||n.f!==c.f)problem(id,'unsupported directed floor movement');
      group.add(n);
    }
    const cutsX=new Set(),cutsY=new Set();
    for(const c of group)for(const [dx,dy] of [[1,0],[0,1]]){
      const n=native.get(String([c.f.id,c.y+dy,c.x+dx]));
      if(group.has(n)&&!c.neighbors.has(n))(dx?cutsX:cutsY).add(dx?n.x:n.y);
    }
    const band=(cuts,n)=>[...cuts].filter(v=>v<=n).length;
    const key=c=>band(cutsX,c.x)+','+band(cutsY,c.y);
    for(const c of group){
      if(c.room)continue;
      const grid=c.f.rows.map(row=>Array(row.length).fill('#'));
      const room={id:id+'-'+(rooms.length+1),spawn:[c.x,c.y]};
      const part=new Set([c]);
      for(const n of part){
        n.room=room;
        grid[n.y][n.x]='.';
        for(const next of n.neighbors)if(key(next)===key(n))part.add(next);
      }
      room.grid=grid.map(row=>row.join(''));
      rooms.push(room);
    }
  }
  const point=c=>[c.room.id,c.x,c.y];
  function locate(address){
    const c=native.get(String(address));
    if(!c)problem(id,'unmeasured survey point');
    return point(c);
  }
  const entry=locate(plan.entry);
  native.get(String(plan.entry)).room.spawn=entry.slice(1);
  const gates={};
  for(const {a,b,e} of endpoints){
    if(a.room===b.room){
      if(e.gate)problem(id,'gate would be bypassed');
      continue;
    }
    const link={id:id+'-pass-'+(links.length+1),from:point(a),to:point(b),reverse:false};
    if(e.gate)gates[link.id]=e.token;
    links.push(link);
  }
  const actions=(plan.actions||[]).map(a=>({id:a.id,verb:a.verb,at:locate(a.at)}));
  return {rooms,links,entry,actions,locate,gates};
}
module.exports={survey};
