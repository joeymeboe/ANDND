// Validate a nonrectangular review across the original desktop grid adapter.
// Entirely synthetic. The inspection strip has no separate position owners.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {execFileSync}=require('node:child_process'),a=require('node:assert/strict');
const {bind,tag}=require('../campaign/room-terrain37.cjs');
const sample=JSON.parse(execFileSync('python3',['-B',path.join(__dirname,'world-crops39.py'),'--sample']));
const {register,plan,borders}=sample;
const source=fs.readFileSync(path.join(__dirname,'../game/square-map.js'),'utf8');
const sm=vm.compileFunction(source+'\nreturn SquareMap;')();
const floor='test',revision=16,known=new Set();
const point=(q,r)=>({q,r});
const marks=new Map([['10,1','#'],['10,2','~'],['10,3','l']]);
function survey({first:[x,y],extent:[w,h]},fill){
 const rows=Array.from({length:h},(_,r)=>Array.from({length:w},(_,q)=>{
    const pos=[q+x,r+y].join();
    if(q+x>=10&&r+y>=4){a(fill);return fill}
    return marks.get(pos)??'.';
 }).join(''));
 const record={register,first:[x,y],rows,floor,heights:rows.map(()=>Array(w).fill(0)),
   source:tag(register),survey:tag(rows)};
 const grid=sm.scene({place:floor,rows},revision);
 const api=bind('editor',record,grid,tag(record));
 return {api,grid,at:(q,r)=>api.address(point(q-x,r-y))};
}
const owners=new Map();
for(const crop of plan.crops){
 const {api,grid}=survey(crop);
 for(const p of grid.cells){
    const ref=api.address(p),k=[p.q+crop.first[0],p.r+crop.first[1]].join();
    a(!known.has(k));known.add(k);owners.set(k,ref);
    a.deepEqual(api.restore(ref),point(p.q,p.r));
 }
}
a.equal(known.size,63);
for(const fill of ['.','#','~'])a.throws(()=>survey({first:[1,1],extent:[12,6]},fill));
const strip=borders.views[0];
const {api,grid,at}=survey(strip);
a.equal(api.windows,2);a.equal(api.sides,3);
for(const p of grid.cells){
 const owner=owners.get([p.q+8,p.r+1].join()),local=api.address(p);
 a.equal(local.window,owner.window);a.deepEqual(local.local,owner.local);
 a.notEqual(local.revision,owner.revision);a.throws(()=>api.restore(owner));
}
const here=at(9,2),there=at(10,2);
const step=(start,end,extra={})=>{
 const hero={id:'hero',cls:'fighter',hp:8,...api.restore(start)};
 return api.preview({units:{hero,...extra}},'hero',end);
};
a.equal(step(here,there).feet,10);a.equal(step(there,here).feet,5);
a.equal(step(here,there).changes,1);
a.equal(step(here,at(10,1)),null);a.equal(step(here,at(10,3)),null);
a.equal(step(here,there,{wolf:{id:'wolf',cls:'wolf',hp:8,...api.restore(there)}}),null);
a.equal(api.inspect(at(9,1),at(11,1)).visible,false);
a.equal(api.inspect(at(9,3),at(11,3)).cover,2);
a.equal(api.inspect(here,at(10,1)).adjacent,false);
a.equal(api.inspect(here,at(10,3)).adjacent,false);
a.equal(api.inspect(here,there).adjacent,true);
grid.cell(null,api.restore(there)).terrain='open';
a.throws(()=>step(here,there));
console.log('PASS 63 positions once, 9 missing. Refused padding as open, wall and rough terrain.');
console.log('PASS original engine, 12 shared inspection positions, cover, wall, occupant, 10 feet out and 5 back. Stale terrain rejected.');
