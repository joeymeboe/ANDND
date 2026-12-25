'use strict';
// Development fixture independent of both acceptance maps.
const A=require('node:assert/strict');
const {query,steps,commit,access}=require('../campaign/unified-route.cjs');
const {assemble,index}=require('../campaign/continuous-space.cjs');
const p=(i,j)=>[7,i,j],from=p(0,0),to=p(0,3),below=[8,0,0];
function build(split){
  const floors={a:{layer:7,fit:{extent:[3,6]},anchor:[0,0,0]},b:{layer:8,fit:{extent:[1,1]},anchor:[0,0,-1]}};
  const places={},endpoints={};
  function add(at,id,neighbors){
    (places[id]??={cells:[],floor:at===below?'b':'a',status:'measured'}).cells.push({at,neighbors});
  }
  const area=([,i,j])=>j>=4?'east':split&&i?'annex':'main';
  for(let i=0;i<3;i++)for(let j=0;j<6;j++){
    const at=p(i,j);
    add(at,area(at),[p(i+1,j),p(i-1,j),p(i,j-1),p(i,j+1)]
      .filter(n=>n[1]>=0&&n[1]<3&&n[2]>=0&&n[2]<6&&(j>=4)===(n[2]>=4)));
  }
  add(below,'cellar',[]);
  endpoints.lock={at:to,landing:p(0,4),route:'latch',status:'measured',origin:'main',destination:'east'};
  endpoints.drop={at:p(0,4),landing:below,route:'drop',status:'measured',origin:'east',destination:'cellar',descentFeet:15};
  return index(assemble({revision:2,floors,places,endpoints}));
}
const a=build(false),b=build(true);
const options={from,to,budget:11,terrain:q=>String(q)===String(p(0,1))?30:5};
const detour=query(a,options);
A.deepEqual(detour.path,query(b,options).path);
A.equal(detour.cost,25);A.equal(detour.prefix.length,2);A.equal(detour.reason,'budget');
A.deepEqual(detour.path.map(s=>s.at),[p(1,0),p(1,1),p(1,2),p(0,2),to]);
A.equal(query(b,{from,to:p(1,2),size:2}).cost,15);
A.equal(query(b,{from,to:p(1,2),size:2,occupied:new Set([String(p(1,2))])}).reason,'occupied');
A.equal(query(b,{from,to,size:2}).reason,'width');
A.equal(query(b,{from,to:p(0,4),size:2}).cost,Infinity);
const moved=new Set([String(p(0,1))]);
A.equal(query(b,{from,to,occupied:moved}).cost,25);
moved.clear();
A.equal(query(b,{from,to,occupied:moved}).cost,15);
A(!steps(b,{from,diagonal:true,occupied:new Set([String(p(0,1))])}).some(s=>String(s.at)===String(p(1,1))));
A.equal(query(b,{from,to,revision:1}).reason,'revision');
const s={doors:{latch:{open:true}},members:{hero:{place:'main',status:'alive',known:[],discoveries:[]}}};
const x={rules:{gates:{latch:{mode:'lock'},drop:{mode:'free'}}}};
const enemy=access(s,x,'foe',{enemy:true}),player=access(s,x,'hero',{revealed:new Set(['lock','drop'])});
const gate={from,to:below,allow:player};
A.equal(query(b,{...gate,allow:access(s,x,'hero')}).reason,'unreachable');
A.equal(query(b,{...gate,allow:enemy}).cost,35);
A.equal(query(b,{...gate,known:(q,e)=>e?.token==='lock'?'threshold':true}).reason,'unreachable');
A.equal(query(b,{...gate,to:p(0,4),known:(q,e)=>e?.token==='lock'?'threshold':true}).cost,20);
A.equal(query(b,{from:below,to}).reason,'unreachable');
const {path}=query(b,gate);
function run(hooks){
  let at=from;
  return commit(b,{...gate,path,current:()=>({from:at}),...hooks,apply:step=>{
    at=step.at;
    return hooks.apply?.(step);
  }});
}
const stopped=run({stop:()=>false,apply:step=>step.total===10?'prone':null});
A.equal(stopped.reason,'prone');A.equal(stopped.cost,10);
let stop=false;
A.deepEqual(run({stop:()=>stop,apply:()=>{stop=true}}).at,p(0,1));
const halted=run({apply:step=>{if(step.total===15)s.doors.latch.open=false}});
A.equal(halted.reason,'invalidated');A.equal(halted.cost,15);A.deepEqual(halted.at,to);
A.equal(query(b,gate).cost,Infinity);
s.doors.latch.open=true;
A.equal(query(b,gate).cost,35);
A.equal(run({before:step=>step.edge?'reaction':null}).cost,15);
A.equal(run({budget:30}).cost,20);
const events=[];
A.equal(run({events:(at,e)=>e?[e.token]:[],apply:step=>{events.push(...step.events)}}).cost,35);
A.deepEqual(events,['lock','drop']);
console.log('PASS weighted split, swept footprint, occupancy, first entry, revision, directed transfer, Stop, gate recheck, reaction, events');
