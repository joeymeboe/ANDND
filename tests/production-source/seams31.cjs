// Public source windows and a synthetic 12-layer measured building.
'use strict';
const a=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const {limits,seamIndex}=require('../../campaign/room-seams31.cjs');
const {Square:S,Area:A}=require('../../campaign/game-runtime.cjs');
const data=JSON.parse(execFileSync('python3',['-B','-c',`
import json
from campaign.room_tiles import register
from campaign.source_geometry import Frame
def floor(n):
    w,h=n,16
    frame=Frame('deck',(640,540),[2+32*i for i in range(w+1)],[4+32*j for j in range(h+1)],'left',5,2)
    rows=[''.join('#' if (x,y)==(14,10) else '~' if (x,y)==(14,7) else '.' for x in range(w)) for y in range(h)]
    return [register(frame,[(128,20),(96,15)],(w,h),'deck',rows),
            dict(region='quay',revision=1,frame=frame.verify([(128,20),(96,15)],(w,h),'deck'),rows=rows)]
print(json.dumps([floor(16),floor(17)]))
`],{encoding:'utf8'}));
let rejected=0;
function deny(fn){a.throws(fn);rejected++}
const [bounded,wide]=data,fit=seamIndex(...bounded),map=seamIndex(...wide);
a.deepEqual([fit.windows,fit.cells,fit.seams],[1,256,0]);
a.deepEqual([map.windows,map.cells],[2,272]);
a.equal(new Set(Array.from({length:272},(_,i)=>JSON.stringify(map.address([i%17,Math.floor(i/17)])))).size,272);
const start=map.address([12,7]);
const forward=map.route(start,[[13,7],[14,7],[15,7],[16,7]]);
a.deepEqual(forward,{address:map.address([16,7]),changes:1,feet:25});
const back=map.route(forward.address,[[15,7],[14,7],[13,7],[12,7]]);
a.deepEqual(back,{address:start,changes:1,feet:25});
const atEdge=map.route(start,[[13,7]]);
a.equal(atEdge.feet+map.route(JSON.parse(JSON.stringify(atEdge.address)),[[14,7],[15,7],[16,7]]).feet,25);
a.equal(map.route(map.address([14,7]),[[13,7]]).feet,5);
deny(()=>map.route(map.address([13,9]),[[14,10]]));
deny(()=>map.route(map.address([13,10]),[[14,9]]));
deny(()=>map.route(map.address([13,7]),[[15,7]]));
deny(()=>map.route(fit.address([12,7]),[[13,7]]));
deny(()=>map.route({...start,local:[0,0]},[]));
for(const change of [
 r=>r.surveyed=false,r=>r.parts.pop(),r=>r.parts[1].tile=[0,0],
 r=>r.parts[0].rows[0]='#'+r.parts[0].rows[0].slice(1),r=>r.parts[1].source_origin[0]++,
 r=>r.parts[1].scale.y[1]+=8,r=>r.parts[1].first[0]--,r=>r.frame.level='loft',
 r=>r.seams.push(r.seams[0]),r=>r.seams.pop(),r=>r.seams[1].baseFeet=20,
 r=>r.seams.push({start:[13,10],end:[14,9],baseFeet:5})
]){
 const [bad,reference]=structuredClone(wide);change(bad);
 deny(()=>seamIndex(bad,reference));
}
const f=wide[1].frame;
a.equal(limits({...f,feet:10}).strategy,'scaleReview');
a.equal(limits({...f,extent:[513,12]}).strategy,'extentReview');
a.equal(limits({...f,pixelSize:[32,34]}).strategy,'spanReview');
console.log('PASS 16×16 direct, 17×16 split into 2 windows. 272 distinct global cells,',map.seams,'matched directed seams. 25 ft each way, 10 ft onto rough, 5 ft off, no transfer surcharge.');
function tower(n){
 const floors=Array.from({length:n},(_,i)=>{
   const f={id:'level'+i,name:'Landing '+(i+1),theme:'hall',rows:bounded[1].rows.slice(),
     scale:structuredClone(bounded[0].parts[0].scale),links:[]};
   if(i===0)f.heights=Array.from({length:16},()=>Array(16).fill(60));
   if(i)f.links.push({id:'down'+i,kind:'down',label:'Down',from:[0,7],via:[-1,7],to:'level'+(i-1),back:'up'+(i-1)});
   if(i<n-1)f.links.push({id:'up'+i,kind:'up',label:'Up',from:[15,7],via:[16,7],to:'level'+(i+1),back:'down'+(i+1)});
   return f;
 });
 return {format:'andnd.square.1',id:'high',revision:1,feet:5,entry:'level0',floors,start:{hero:[0,7],ally:[1,7]},
   encounter:{floor:'level0',objective:'clear',template:'dire-wolf',at:[15,15],effects:{victory:'ok',withdrawal:'left',defeat:'lost'}}};
}
const doc=tower(12),model=S.map(doc),grid=model.get('level0');
a.equal(grid.cells.length,256);a.equal(grid.cells[0].height,60);
const team={units:{hero:{id:'hero',q:12,r:7}}};
a.equal(grid.paths(team,'hero').get('15,7').cost,15); // The cheapest route skirts the rough square.
const direct=[13,14,15].reduce((total,q)=>total+grid.stepCost(team,'hero',{q,r:7},{q:q-1,r:7}),0);
a.equal(direct,map.route(start,[[13,7],[14,7],[15,7]]).feet);
deny(()=>S.map(tower(13)));
for(const change of [
 x=>{const f=x.floors[0];f.rows=wide[1].rows;delete f.heights;f.scale.x=[17,544,85];f.links[0].from=[16,7];f.links[0].via=[17,7]},
 x=>x.floors[0].heights[0][0]=65,
 x=>x.floors[0].heights[0][0]=1,
 x=>x.floors[3].id='level1',
 x=>x.floors[2].links[0].back='up0',
 x=>x.floors[1].links[0].kind='up',
 x=>x.floors[0].links[0].to='level11'
]){const bad=structuredClone(doc);change(bad);deny(()=>S.map(bad))}
for(const lead of ['hero','ally']){
 let s=S.create(doc,1832,'wizard');
 if(lead!==s.selected)s=S.step(doc,s,{kind:'select',actorId:lead});
 const digest=[];
 for(const up of [true,false])for(let i=0;i<11;i++){
   const index=up?i:11-i,to=up?index+1:index-1,link=(up?'up':'down')+index;
   const prior=s,request={kind:'passage',id:link};
   s=S.step(doc,s,request);
   if(s.walk){
     a.equal(s.arrivals,prior.arrivals);a.equal(s.floor,prior.floor);
     a.equal(s.walk.linkId,link);
     const cold=JSON.parse(JSON.stringify(s));S.validate(doc,cold);
     const arrived=S.step(doc,cold,{kind:'finish'});
     a.deepEqual(S.step(doc,s,{kind:'finish'}),arrived);s=arrived;
   }
   a.equal(s.floor,'level'+to);a.equal(s.arrivals,prior.arrivals+1);
   a.deepEqual(s.positions[lead],{q:up?0:15,r:7});
   a.deepEqual(s.positions[lead==='hero'?'ally':'hero'],{q:up?1:14,r:7});
   a.equal(s.selected,lead);a.equal(s.walk,null);
   const cold=JSON.parse(JSON.stringify(s));S.validate(doc,cold);a.deepEqual(cold,s);
   deny(()=>S.step(doc,cold,{kind:'finish'}));digest.push(A.hash(A.canonical(cold)));
 }
 a.equal(s.arrivals,22);
 console.log('PASS',lead,'12 floors, 11 reciprocal pairs, 22 crossings. Full transition digest',A.hash(A.canonical(digest)));
}
console.log('PASS',rejected,'invalid seams, windows, heights, floors, pairs, addresses and duplicate arrivals refused.');
