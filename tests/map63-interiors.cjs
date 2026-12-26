'use strict';
// Independent expected counts and geometry. The registered shared-session
// journey and actual phone-sized presentation are tested separately.
const A=require('node:assert/strict');
const {plan,compile,validate,verifyFronts}=require('../campaign/interiors74/index.cjs');
const {environment}=require('../campaign/world72/index.cjs');
const {furnish}=require('../campaign/interiors-art74/index.cjs');
const {pilot}=require('./map63-interiors-play.cjs');
const {contains}=require('../campaign/room-build/placement/solver/fit.cjs');
const lib=require('../campaign/room-build/assets/accessories/index.cjs').open();
const base=require('../campaign/adventures/pool-road-preview/pack.json');
const world=require('../campaign/adventures/pool-road-preview/world.json');
const data=require('../campaign/adventures/pool-road-preview/interiors.json');
const kitchen=Object.freeze({...pilot,role:'mercantile',anchor:'e1',actions:['e1']});
const testSite=(notes,options={})=>({anchor:'store',role:'house',inventory:{notes},
  name:'Workshop',text:'Late afternoon.',inspect:{name:'Inspect the chest',text:'It is empty.'},...options});
const fit=(notes,extra)=>plan(testSite(notes,extra));
const render=room=>furnish(room,id=>({size:lib.get(id).footprint}));
const floor=(room,inspect)=>{
  const seen=validate(room,[inspect,...room.interior.actions]);
  const {objects,door,stair}=room.interior;
  for(const opening of [door,stair].filter(Boolean))A(seen.has(String(opening)));
  for(const [i,o] of objects.entries())for(let y=o.y;y<o.y+o.h;y++)for(let x=o.x;x<o.x+o.w;x++){
    A.equal(room.grid[y][x],'#');
    A(!objects.slice(0,i).some(q=>x>=q.x&&x<q.x+q.w&&y>=q.y&&y<q.y+q.h));
  }
  return seen.size;
};

// The notes are counted on input. No measurements, reservations or offsets
// were supplied. Reordering the statements may change placement, never counts.
const p=plan(kitchen,[11,8]);
A.deepEqual(p,plan(kitchen,[11,8]));
A.equal(floor(p.room,p.inspect),79);
A.equal(p.room.interior.dimensions,'estimated from facade');
A.equal(p.report.requested,13);A.equal(p.report.delivered,13);
A.equal(new Set(p.report.assignments.map(a=>a.id)).size,13);
A.deepEqual(p.report.assignments.map(a=>a.line),[1,1,1,1,1,1,2,2,2,2,2,2,2]);
A(p.room.grid.every(s=>s[5]==='.'));
A(!JSON.stringify(p.room).includes('Four chairs around'));
A(!JSON.stringify(p.report).includes('Four chairs around'));
const built=render(p.room),pieces=built.objects.flatMap(o=>o.pieces);
A.equal(pieces.length,13);
A.deepEqual(pieces.map(p=>p[0]).sort(),['long-table','oil-lamp','chair','chair','chair','chair',
  'writing-desk','taper','taper','banded-trunk','arched-wardrobe','bookcase','bookcase'].sort());
A.equal(built.interior.lights.length,3);
const posed=([id,x,y,z,s,t])=>{
  A.equal(s,.1);
  return lib.pose(id,[x,y,z].map(n=>Math.round(n*20)/2),t);
};
const object=id=>pieces.find(p=>p[0]===id);
const table=posed(object('long-table'));
for(const piece of pieces.filter(p=>p[0]==='chair')){
  const chair=posed(piece);
  const [u,v]=chair.normal,[dx,dy]=chair.center.map((n,i)=>table.center[i]-n);
  A(dx*u+dy*v>0,'seat must face the table');
}
for(const [support,detail,count] of [['long-table','oil-lamp',1],['writing-desk','taper',2]]){
  const s=posed(object(support)).surfaces[0];
  const [x,y,z]=s.center,[w,h]=s.size;
  const items=pieces.filter(r=>r[0]===detail).map(posed);
  A.equal(items.length,count);
  for(const item of items){
    A.equal(item.center[2],z);A(contains([x-w/2,y-h/2,w,h],item.region));
    const [i,j,k]=item.anchors.wick;
    A(built.interior.lights.some(q=>Math.hypot(q[0]*10-i,q[1]*10-j,q[2]*10-k)<1e-6));
  }
}
const reordered=fit('Two chairs around the table. Two candles on the table. A chest. A table. Inspect the chest.');
A.equal(render(reordered.room).objects.flatMap(o=>o.pieces).length,6);
const refit=fit('A chest. A table. Two beds. A wardrobe. Inspect the chest.',{size:[3,4]});
A(refit.report.backtracks>0);A.equal(floor(refit.room,refit.inspect),2);
A.equal(render(refit.room).objects.length,5);
const narrow=fit('A desk. Two candles on the desk. A bed. A chair near the desk. A wardrobe. Inspect the wardrobe.',
 {size:[4,4],inspect:{name:'Inspect the wardrobe',text:'There are no coats.'}});
A.equal(render(narrow.room).objects.flatMap(o=>o.pieces).length,6);
A.equal(floor(narrow.room,narrow.inspect),12);

// Both generated levels go through normal assembly and retain the original
// gate, conversation identity and matched stair pair. No release writes.
const other=structuredClone(data);
const pair=other.sites.find(s=>s.upper);
pair.inventory={notes:'A desk. Two candles on the desk. A chest. Inspect the chest. Keep the aisle clear.'};
delete pair.upper.recipe;
pair.upper.inventory={notes:'A bed. A desk. A lamp on the desk. A wardrobe. An armchair. Inspect the desk.',host:'armchair'};
const original=JSON.stringify(base),pack=compile(base,other,world),env=environment(pack,world);
A.equal(original,JSON.stringify(base));verifyFronts(pack,env);
const lower=pack.areas.find(a=>a.id==='interior-'+pair.anchor),upper=pack.areas.find(a=>a.id==='upper-'+pair.anchor);
A.deepEqual(lower.interior.stair,upper.interior.stair);
A.deepEqual(pack.links.find(l=>l.id==='enter-'+pair.anchor).requires,['force-'+pair.anchor]);
A.deepEqual(pack.links.find(l=>l.from===lower.id&&l.to===upper.id).arrival,upper.spawn);
A.deepEqual(pack.links.find(l=>l.from===upper.id&&l.to===lower.id).arrival,lower.interior.stair);
A.equal(env.areas[upper.id].anchors[pair.upper.conversation.id].kind,'npc');
A.equal(env.areas[upper.id].anchors[pair.upper.conversation.id].fittings.length,1);
A(env.areas[upper.id].anchors[pair.upper.conversation.id].seat);
A.equal(env.areas[upper.id].interior.lights.length,1);

const bad=[
  ['A chest. Take the chest.',/inspection/],
  ['A chest. Inspect the chest. Open the chest.',/inspection/],
  ['A red chest. Inspect the chest.',/modifier/],
  ['A chest. No chests. Inspect the chest.',/contradictory/],
  ['A chest.\nThe floor floods on entry.\nInspect the chest.',/unparsed clause · line 2/],
  ['Two chests. Inspect the chest.',/unresolved action target/],
  ['A table. A lamp. Inspect the table.',/unsupported-mount/],
  ['A chest. A lamp on the chest. Inspect the chest.',/no measured support/],
  ['A table. A lamp on the table. Inspect the lamp.',/own a floor footprint/],
  ['A chest. A bed near the chest. Inspect the chest.',/unsupported seating/],
  ['A chest. Inspect the chest. Keep the 10-foot aisle clear.',/unsupported clearance/],
  ['A chest. Inspect the chest. A window.',/unsupported feature/],
  ['A chest. Inspect the chest. No rug.',/shell feature/],
  ['A chest. Inspect the chest. A guard.',/unsupported occupant/],
  ['A chest. Inspect the chest.\nRoom Y: A book.',/foreign heading/],
  ['A chest. Inspect the chest.',/competing recipe/,{furnish:[]}],
  ['A chest. Inspect the chest.',/competing recipe/,{recipe:'house'}],
  ['A chest. Inspect the chest.',/interaction host/,{actions:['host']}],
  ['A chest. Inspect the chest.',/no connected fit/,{size:[3,4],inventory:{notes:'Twelve crates. A chest. Inspect the chest.'}}],
  ['A chest. Inspect the chest.',/threshold textile/,{size:[2,3]}]
];
for(const [notes,reason,extra] of bad)A.throws(()=>fit(notes,extra),reason);
const forged=structuredClone(other);
forged.sites.find(s=>s.upper).upper.inventory.coordinates=[1,1];
A.throws(()=>compile(base,forged,world),/expected notes/);
A.equal(JSON.stringify(base),original);
console.log(JSON.stringify({digest:p.report.digest,models:pieces.length,lights:built.interior.lights.length,
  refitTrials:refit.report.tried,refitBacktracks:refit.report.backtracks,pairedStairs:true,refusals:bad.length+1},null,2));
