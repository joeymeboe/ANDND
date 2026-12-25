'use strict';
const {isDeepStrictEqual:eq}=require('node:util');
const {messageLine}=require('../paired-effects.cjs');
const point=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isSafeInteger);
// One-way UA Telepathy, p.4. Only the two established party identities.
// Known terrain is necessary but never substitutes for current visibility.
function contact(geo,s,k,t){
  if(k!==s.actor||!['hero','ally'].includes(k)||t!==(k==='hero'?'ally':'hero')||
     !s.grouped||s.sheets[k].id!==k||s.sheets[t].id!==t)return false;
  const a=s.members[k],b=s.members[t],g=geo.places[a.place];
  if(g?.status!=='measured'||g.hold||g.barriers?.length!==0||!Array.isArray(g.cells)||
     geo.floors?.[g.floor]?.fit?.feet!==5||a.place!==b.place||
     !point(a.position)||!point(b.position)||a.position[0]!==b.position[0]||
     !a.seen?.includes(a.place)||!Array.isArray(a.cells)||!a.cells.some(c=>eq(c,a.position))||
     s.world.smoke?.includes(a.place)||a.canSee===false||a.blinded===true||b.hidden===true||b.invisible||
     [s.concentrations,s.buffs].some(rows=>rows?.some(x=>x.spell==='invisibility'&&x.left>0&&
       (x.target===t||x.targets?.includes(t)))))return false;
  const linked=(from,to)=>g.cells.some(c=>!c.solid&&eq(c.at,from)&&c.neighbors?.some(v=>eq(v,to)));
  const adjacent=Math.abs(a.position[1]-b.position[1])+Math.abs(a.position[2]-b.position[2])===1;
  return adjacent?linked(a.position,b.position)&&linked(b.position,a.position):messageLine(a,b,5,linked);
}
module.exports={contact};
