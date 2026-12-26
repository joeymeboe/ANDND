'use strict';
const A=require('node:assert/strict');
const {measure}=require('../campaign/interiors74/fit.cjs');
const {plan,compile,validate}=require('../campaign/interiors74/index.cjs');
const base=require('../campaign/adventures/pool-road-preview/pack.json');
const world=require('../campaign/adventures/pool-road-preview/world.json');
const annex=require('../campaign/adventures/pool-road-preview/interiors.json');
const {outline,example}=require('./map63-outline-play.cjs');
const {description,id}=require('./map63-actions-play.cjs');
const ann=structuredClone(annex),site=ann.sites.find(s=>s.anchor==='e1');
const regular=plan(Object.assign(site,description),[11,8]);
A.equal(regular.report.digest,'66114dc71866c6137361f617e238c2251431a1c3b7d126c0fb8aab90d6095143');
Object.assign(site,example);
A.deepEqual(measure(outline),{...outline,area:68,size:[11,8]});
const cut={rows:['.....','..#..','..#..','.....','.....'],door:[1,4]};
A.deepEqual(measure(cut),{...cut,area:23,size:[5,5]});
const p=plan(site,[9,9]);
A.deepEqual(p,plan(structuredClone(site),[12,10]));
A.deepEqual(p,plan({...site,size:[11,8]}));
const {room,inspections,report}=p,{interior:i}=room;
A.equal(i.dimensions,'measured');
A.deepEqual(i.outline,outline.rows);
A.deepEqual(room.spawn,outline.door);
A.deepEqual(i.door,outline.door);
A.equal(i.objects.length,6);
A.equal(report.delivered,13);
A.deepEqual(inspections.map(r=>r.requires),[[],[id('marks')],[id('marks')],['lid','lining'].map(id)]);
A.equal(new Set(inspections.map(r=>String(r.at))).size,2);
const clear=validate(room,[...inspections,...i.actions]);
A.equal(clear.size,59);
for(let y=0;y<8;y++)A(clear.has('7,'+y));
const solid=new Set();
for(const o of i.objects)for(let x=o.x;x<o.x+o.w;x++)for(let y=o.y;y<o.y+o.h;y++){
  const cell=x+','+y;
  A(!solid.has(cell));solid.add(cell);
  A.equal(outline.rows[y][x],'.');A.equal(room.grid[y][x],'#');
}
A.equal(solid.size,9);
for(let x=0;x<11;x++)for(let y=0;y<8;y++){
  const key=x+','+y;
  A.equal(clear.has(key)||solid.has(key),x>=5||y>=4);
}
const changed=structuredClone(site);
changed.outline.rows[1]='####.......';
const expanded=plan(changed);
A.notEqual(expanded.report.digest,p.report.digest);
A.deepEqual(expanded.room.interior.objects,i.objects);
const pack=compile(base,ann,world),real=pack.areas.find(a=>a.id===room.id);
A.deepEqual(real.grid,room.grid);A.deepEqual(real.interior,i);
const link=k=>pack.links.find(l=>l.id===k+'-e1'),enter=link('enter'),leave=link('leave');
A.equal(enter.from,leave.to);A.equal(enter.to,room.id);A.equal(leave.from,room.id);
A.deepEqual(enter.at,leave.arrival);
A.deepEqual(enter.arrival,outline.door);A.deepEqual(leave.at,outline.door);
A.deepEqual(real.interior.actions.map(a=>a.id),['e1']);
A.deepEqual(pack.events.filter(a=>a.area===room.id).map(a=>[a.id,a.at,a.requires]),
            inspections.map(a=>[a.id,a.at,a.requires]));
const cases=[
 [s=>s.outline=null,/descriptor/],
 [s=>s.outline.stair=[1,1],/descriptor/],
 [s=>s.outline.rows=[],/bounds/],
 [s=>s.outline.rows[0]='.',/rows/],
 [s=>s.outline.rows[0]='#####?.....',/rows/],
 [s=>delete s.outline.rows[1],/rows/],
 [s=>s.outline.rows[0]='.'.repeat(513),/bounds/],
 [s=>s.size=[10,8],/conflicting size/],
 [s=>s.outline.door=[7,1],/south frontage/],
 [s=>s.outline.door=[10.5,7],/south frontage/],
 [s=>s.outline.rows[7]='.......#...',/south frontage/],
 [s=>s.outline.rows[6]='.......#...',/inward landing/],
 [s=>s.outline.rows[0]='.####......',/disconnected/],
 [s=>s.outline.rows[3]='####...#...',/aisle/],
 [s=>s.outline={rows:['#.#','..#','#.#','...'],door:[1,3]},/no connected fit/],
 [s=>s.upper={},/paired landings/]
];
for(const [edit,why] of cases){
  const bad=structuredClone(site);edit(bad);
  A.throws(()=>plan(bad,[11,8]),why);
}
// The final planner must independently refuse a manual placement in a
// missing square, even if the solid mask would look identical afterwards.
const desk={kind:'desk',zone:'NW',face:'S',size:[1,1],inspect:true};
const manual={...site,inventory:undefined,actions:undefined,
  inspect:{name:'Inspect the desk',text:'A dry nib.'},furnish:[desk]};
for(const inset of [[0,0],[7,6],[7,7]])
  A.throws(()=>plan({...manual,furnish:[{...desk,inset}]}),/no connected footprint/);
A.equal(regular.room.grid.join('').split('.').length-1,79);
console.log(JSON.stringify({layout:report.digest,regular:regular.report.digest,measured:68,
  clear:clear.size,solid:solid.size,absent:20,offered:inspections.length,
  groups:i.objects.length,models:report.delivered,inverse:true,refusals:cases.length+3}));
