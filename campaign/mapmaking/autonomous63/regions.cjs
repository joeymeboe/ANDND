'use strict';
// A cited marker may identify a physical region only when it falls on
// supported floor and no competing room key occupies its component.
function regions(trace,brief){
  const plan=structuredClone(trace.plan),holds=[],links=[];
  if(!plan||!trace.sheets.length)return {plan,holds,links};
  for(const floor of plan.floors){
    const sheet=trace.sheets.find(s=>s.id===floor.id);
    const grid=sheet?.calibration.grid,feet=sheet?.calibration.feet;
    const labels=brief.regions.filter(r=>r.floor===floor.id);
    if(!grid||!feet||!labels.length)continue;
    const cuts=new Set();
    for(const {a,b} of [...plan.walls,...plan.doors])if(a[0]===floor.id){
      cuts.add(a.slice(1)+'/'+b.slice(1));cuts.add(b.slice(1)+'/'+a.slice(1));
    }
    const components=[],regionAt=new Map();
    for(let y=0;y<floor.rows.length;y++)for(let x=0;x<floor.rows[y].length;x++){
      if(floor.rows[y][x]!=='.'||regionAt.has(String([y,x])))continue;
      const id=components.length,group=[[y,x]];components.push(group);
      regionAt.set(String([y,x]),id);
      for(const [r,c] of group)for(const p of [[r-1,c],[r+1,c],[r,c-1],[r,c+1]]){
        if(regionAt.has(String(p))||floor.rows[p[0]]?.[p[1]]!=='.'||cuts.has([r,c]+'/'+p))continue;
        regionAt.set(String(p),id);group.push(p);
      }
    }
    const found=new Map();
    for(const label of labels){
      if(!label.marker){holds.push('missing native marker '+label.id);continue}
      const [x,y,u,v]=label.marker.box;
      const n=feet/5;
      const cell=[Math.floor(((y+v)/2-grid.y)/grid.dy),Math.floor(((x+u)/2-grid.x)/grid.dx)];
      const component=regionAt.get(String(cell.map(k=>k*n+Math.floor(n/2))));
      if(component==null||sheet.surface.uncertain.some(a=>String(a)===String(cell))){
        holds.push('unverified marker location '+label.id);continue;
      }
      if(found.has(component)){
        holds.push('competing keys '+found.get(component).id+' '+label.id);continue;
      }
      found.set(component,label);
      links.push({id:label.id,source:label.marker,cell,component});
    }
    if(found.size!==components.length)holds.push('unkeyed components '+floor.id);
    if(labels.length<2||found.size!==components.length||holds.length)continue;
    floor.regions=components.map((cells,k)=>{
      const rs=cells.map(p=>p[0]),cs=cells.map(p=>p[1]);
      const rect=[Math.min(...rs),Math.min(...cs),Math.max(...rs),Math.max(...cs)];
      return {id:found.get(k).room,rect};
    });
    // The V2 placement adapter uses rectangles with masked holes. It
    // rejects overlapping rectangles instead of guessing a partition.
  }
  return {plan,holds,links};
}
module.exports={regions};
