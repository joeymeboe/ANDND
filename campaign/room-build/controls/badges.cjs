'use strict';
// Host-only display adjustment. Keep world points, landings, route indices,
// hit polygons and image pixels exactly as supplied by the current view.
const distance=([x,y],[u,v])=>(u-x)**2+(v-y)**2;
function arrange(view,portals,protectedIds,width,height){
  const occupied=[...protectedIds].map(id=>view.points[id]);
  const fixed=[],slots=portals.map(p=>view.points[p.point]);
  const fits=([x,y],margin)=>x>=11&&y>=11&&x<=width-11&&y<=height-11&&
    occupied.every(p=>distance(p,[x,y])>=margin**2)&&
    fixed.every(p=>distance(p,[x,y])>=22**2);
  // Reserve unmoved badges first, so a displaced label cannot cause a chain
  // of avoidable moves. A point reused by an actor is never edited in place.
  const displaced=[];
  for(const [i,p] of slots.entries()){
    if(fits(p,18))fixed.push(p);
    else displaced.push(i);
  }
  for(const i of displaced){
    const [x,y]=slots[i],outward=Math.atan2(y-height/2,x-width/2);
    let found;
    for(let radius=1;!found&&radius<=Math.hypot(width,height);radius+=radius<24?1:4){
      for(let k=0;k<32;k++){
        const a=outward+Math.ceil(k/2)*(k%2?1:-1)*Math.PI/16;
        const p=[x+radius*Math.cos(a),y+radius*Math.sin(a)].map(n=>Math.round(n*100)/100);
        if(fits(p,21)){found=p;break}
      }
    }
    if(!found)throw Error('Room badge space unavailable');
    slots[i]=found;fixed.push(found);
  }
  return slots;
}
function separate(frame){
  const protectedIds=new Set(frame.actors.filter(x=>x!==null));
  for(const p of frame.portals){
    if(p.at!==null)protectedIds.add(p.at);
    for(const step of p.steps)protectedIds.add(step.point);
  }
  const slots=frame.views.map(v=>arrange(v,frame.portals,protectedIds,frame.width,frame.height));
  for(const [i,p] of frame.portals.entries()){
    const original=p.point;
    if(frame.views.every((v,j)=>v.points[original]===slots[j][i]))continue;
    p.point=frame.views[0].points.length;
    for(const [j,v] of frame.views.entries()){
      v.points.push(slots[j][i]);
      // 4.3 only supplies a region for a unique original target. Keep its
      // coordinates unchanged and associate it with the new display index.
      const hit=v.hits?.find(h=>h.point===original);
      if(hit)hit.point=p.point;
    }
  }
}
module.exports={separate};
