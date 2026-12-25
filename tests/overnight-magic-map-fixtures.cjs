'use strict';
// Synthetic unit-square geometry, no campaign inputs. Views carry only the
// point cardinality needed for the host join. Mount the mesh directly for GL.
const {hash,canonical}=require('../game/area.js');
const map=require('../campaign/magic-map.cjs');
const session=require('../campaign/magic-session.cjs');
const approved=require('../evidence/production/animation-engine/v1/approved.json');
const peer={magic:1,orbit:1,floor:1,magicMap:1};
const play='3'.repeat(32),place='example';
function frame(actor='hero'){
  const points=[[.5,.5,0],[.5,1.5,0],[1.5,.5,0],[2,.5,1],[1.5,1.5,0],[1.5,2.5,.75],
    [0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,2,0],[1,2,0],[2,2,0],[2,3,0],[1,3,0],
    [0,2,1],[1,2,1],[1,3,1],[2,3,1],[2,4,0],[2,4,1]];
  const orbit={v:1,points,xyz:[[0,0,0],[4,0,0],[4,4,0],[0,4,0],[2,0,0],[2,2,0],[2,2,2],[2,0,2]],
    tri:[[0,1,2,0,-1],[0,2,3,0,-1],[4,5,6,1,-1],[4,6,7,1,-1]],cuts:[],
    rgb:[[116,93,72],[162,144,127]],lights:[]};
  const actors=actor==='hero'?[0,1]:[1,0];
  const party=actors.map(point=>({slot:point===0?'hero':'ally',point,facing:null}));
  return {width:320,height:276,actors,views:[0,1].map(()=>({points:points.map(()=>[0,0])})),
    orbit,portals:[],walk:{v:1,key:hash(JSON.stringify([play,actor,place])).slice(0,16),party,routes:[]},
    floor:{v:1,key:hash(actor).slice(0,24),offset:[7,-3],cells:[],walls:[]}};
}
function view(actor='hero',revision=2){
  const head=hash('example-'+revision);
  return {stamp:hash(canonical([play,revision,head])),actor,revision,frame:frame(actor),
    actions:[],journal:[],paused:false,pending:false,encounter:false,outcome:null};
}
function personal(actor='hero',target='both'){
  const v=view(actor),id='longstrider',k=actor,head=hash('example-'+v.revision);
  const members={hero:{place,status:'alive',position:[0,0,0]},ally:{place,status:'alive',position:[0,0,1]}};
  const before={actor,play,members,revision:1,pending:{op:'ability',key:{id,target}}};
  const state={play:{actor,play,revision:2,members:structuredClone(members),buffs:[
    {target:'hero',spell:id,left:10},{target:'ally',spell:id,left:10}].filter(r=>target==='both'||r.target===target)}};
  const rows=[{audience:['hero','ally'],cause:'personal.'+id,target:target==='both'?k:target,
    line:'Visible',data:{id,actor,target}}];
  const dm={head:()=>head,resolve:()=>rows};
  v.magic=session.project(v,state.play,before,rows);
  return {v,state,before,dm,rows};
}
function ward(){
  const v=view();
  v.magic=structuredClone(approved);v.stamp=v.magic.stamp;
  return v;
}
function example(kind,material,phase,location,actor='hero',count=1){
  const v=view(actor),hold=phase==='hold';
  const c={id:hash(JSON.stringify([kind,phase,actor,count])).slice(0,16),kind,material,phase,
    from:'actor',to:'target',count};
  v.magic={v:1,stamp:v.stamp,events:hold?[]:[c],active:hold?[c]:[]};
  return {v,row:{...map.identity(v),id:c.id,phase,disclosed:true,...location}};
}
const clear=(from,to)=>({from,to,disclosed:true,clear:true,blocked:false});
const path=(...segments)=>({mode:'path',segments});
const surface=(...triangles)=>({mode:'surface',fragments:triangles.map(points=>({points,clipped:true,disclosed:true}))});
function shapes(actor='hero'){
  const p=actor==='hero'?0:1;
  return {
    missile:example('missile','force','hit',path(clear(p,2),clear(p,4),clear(p,2)),actor,3),
    fork:example('arc','lightning','hit',path(clear(p,4),clear(4,2),clear(4,5)),actor,3),
    block:example('ray','ice','block',path({from:p,disclosed:true,clear:true,blocked:true,stop:3,stopDisclosed:true}),actor),
    raised:example('burst','fire','hit',{mode:'impact',approved:true,point:5},actor),
    wall:example('wall','ice','hold',surface([10,11,16],[10,16,15],[11,14,17],[11,17,16],[13,19,20],[13,20,18]),actor),
    vines:example('vines','nature','hold',surface([6,7,8],[6,8,9],[9,8,11],[9,11,10]),actor)
  };
}
module.exports={peer,view,ward,example,personal,shapes};
