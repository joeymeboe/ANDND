'use strict';
// Host geometry, never an ability grant. Only the observer's explicit
// endpoints and the survey's directed edges may enter the result.
const {check,key,integer}=require('../rules-expansion/record.cjs');
const G=require('../spell-world/geometry.cjs');
const point=p=>p&&[p.q,p.r,p.z??0].every(Number.isSafeInteger);
const same=(a,b)=>point(a)&&point(b)&&G.key(a)===G.key(b);
const pos=p=>({q:p.q,r:p.r,...(p.z===undefined?{}:{z:p.z})});
const vacant=(s,place,p)=>!Object.values(s.units).some(u=>u.place===place&&(!point(u.position)||same(u.position,p)));
function validate(room){
  const cells=room.cells.map(c=>c.position);
  G.graph({cells,links:room.links??[]});
  for(const v of room.views){
    const ids=new Set();
    for(const subject of v.subjects??[]){
      check(key(subject.id)&&!ids.has(subject.id)&&point(subject.position)&&
        v.visible.some(p=>same(p,subject.position)));
      ids.add(subject.id);
    }
  }
}
function footprint(layout,s,actor,feet){
  check(integer(feet,0,10000));
  if(s.school?.awake&&s.school.rows.some(r=>r.mode==='distracting-haze'&&r.targets.includes(actor)))
    feet=Math.min(feet,10);
  const u=s.units[actor],room=layout.rooms.find(r=>r.id===u?.place);
  if(!room||!Object.hasOwn(s.seats,actor)||!u.hp||u.dead||u.incapacitated||!point(u.position))return null;
  if(s.school?.elemental&&s.school.rows.some(r=>r.mode==='radiant-beam'&&r.targets.includes(actor)))return null;
  const views=room.views.filter(v=>v.actor===actor&&v.revision===s.revision&&same(v.from,u.position));
  if(views.length!==1||views[0].verified!==true)return null;
  const view=views[0],known=new Set(view.visible.map(G.key)),origin=G.key(u.position);
  known.add(origin);
  const cells=room.cells.filter(c=>c.open&&known.has(G.key(c.position))&&G.distance(u.position,c.position)<=feet)
    .map(c=>pos(c.position));
  const keys=new Set(cells.map(G.key));
  if(!keys.has(origin))return null;
  const subjects={creatures:[],objects:[]};
  const unseen=id=>s.school?.travel&&!s.units[id]?.outlined&&
    !(s.school.elemental&&s.school.rows.some(r=>r.mode==='light'&&r.targets.includes(id)))&&s.school.rows.some(r=>
    ['step-from-sight','chameleon'].includes(r.mode)&&r.targets.includes(id))||s.talentEffects&&(s.units[id]?.concealed||
    s.talentEffects.some(x=>x.id==='blind-spot'&&x.owner===id&&x.target===actor));
  for(const {id,position} of view.subjects??[]){
    const t=s.units[id];
    if(unseen(id)||!Object.hasOwn(s.units,id)||t.place!==u.place||!same(position,t.position)||!keys.has(G.key(position))||
       t.hidden||t.invisible&&!t.outlined)continue;
    subjects[t.kind==='object'?'objects':'creatures'].push(id);
  }
  // A missing landing can itself reveal a concealed blocker. Suppress
  // occupancy-dependent output for the whole view in that case.
  const unknown=Object.entries(s.units).some(([id,v])=>id!==actor&&v.place===u.place&&
    (unseen(id)||!point(v.position)||v.hidden||v.invisible&&!v.outlined||
      (view.subjects&&known.has(G.key(v.position))&&
       !view.subjects.some(w=>w.id===id&&same(w.position,v.position)))));
  const reserved=p=>s.school?.physical&&s.school.rows.some(r=>r.place===u.place&&r.cells?.some(c=>same(c,p)))||
    s.talentEffects?.some(r=>r.id==='mystic-hand'&&r.place===u.place&&
    p.q===r.top.q&&p.r===r.top.r&&(p.z??0)>=(r.landing.z??0)&&(p.z??0)<=r.top.z);
  const empty=unknown?[]:cells.filter(p=>!reserved(p)&&vacant(s,u.place,p)),open=new Set(empty.map(G.key));
  const links=(room.links??[]).filter(e=>keys.has(G.key(e.from))&&keys.has(G.key(e.to)));
  // Spread may include an occupied square. A movement path must have
  // an empty landing at every step, including its final destination.
  const area=G.graph({cells,links}).burst(u.position,feet);
  const edges=new Map();
  for(const e of links)if(e.walk&&open.has(G.key(e.to))){
    const k=G.key(e.from);if(!edges.has(k))edges.set(k,[]);
    edges.get(k).push(e);
  }
  const best=new Map([[origin,{steps:[],feet:0}]]),queue=[origin];
  for(let i=0;i<queue.length;i++){
    const a=best.get(queue[i]);
    for(const e of edges.get(queue[i])??[]){
      const cost=a.feet+e.feet,k=G.key(e.to);
      if(cost>feet||best.get(k)?.feet<=cost)continue;
      best.set(k,{steps:[...a.steps,pos(e.to)],feet:cost});queue.push(k);
    }
  }
  best.delete(origin);
  return {...subjects,cells,empty,area,paths:[...best.values()]};
}
module.exports={validate,footprint,same,point,pos,vacant};
