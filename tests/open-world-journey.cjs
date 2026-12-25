'use strict';
// Synthetic characters only. Normal signed operations, no placement writer,
// fixture saves or live network. Each visit can seed the actual offline UI.
const assert=require('node:assert/strict');
const {generation}=require('../campaign/offline/pack/read.cjs');
const sync=require('../campaign/offline/sync/engine.cjs');
const M=require('../campaign/offline/sync/phone.cjs');
const K=require('../campaign/game-runtime.cjs').Characters.house43.creator;
const reader=()=>require('../campaign/dm-house43.cjs').open();
const play='6'.repeat(32);
function route(node,from,to,allow=()=>true){
 const queue=[from],parent=new Map([[String(from),null]]);
 for(const p of queue){
   if(String(p)===String(to)){
     const result=[];
     for(let q=p;parent.get(String(q));q=parent.get(String(q)))result.push(node.xy(q));
     return result.reverse();
   }
   for(const q of node.byAt.get(String(p)).neighbors)if(!parent.has(String(q))&&allow(node.xy(q))){
     parent.set(String(q),p);queue.push(q);
   }
 }
 throw Error('No route '+from+' → '+to);
}
function journey({visit=()=>{},width=390,stop,dm=reader(),seed=7,prior=false}={}){
 const src=require('../campaign/shared-world/index.cjs').catalog(),node=src.nodes['village-1'],a=src.land.anchors;
 let raw=null,cp,n=0,phone,engine;
 const store={read:()=>raw,write:(id,old,next)=>{assert.equal(id,play);assert.equal(old,raw);raw=next}};
 const bind=reader=>{dm=reader;phone=M.open({dm,generation,store});engine=sync.bind(dm,generation)};
 const commit=fields=>cp=phone.commit({play,width,operation:(++n).toString(16).padStart(32,'0'),...fields});
 const state=()=>engine.inspect(cp).state,actions=()=>dm.scene(state()).actions;
 const current=()=>cp.snapshot.state.play,member=()=>current().members[current().actor];
 const where=()=>node.xy(member().position);
 function choose(predicate,confirm=true){
   const act=actions().find(predicate);
   assert(act,'No offer '+predicate+' at '+member().position);
   commit({op:'choose',stamp:engine.inspect(cp).stamp,choice:act.id,routine:0});
   if(confirm&&current().pending)choose(a=>a.op==='confirm');
 }
 const steps=[];
 function walk(to,allow){
   for(const xy of route(node,member().position,node.at(to),allow)){
     const clock=current().clock;
     choose(a=>a.op==='step'&&String(a.target)===String(node.at(xy)));
     assert.deepEqual(where(),xy);
     assert.equal(current().clock,clock+1);
     steps.push(xy);
   }
 }
 function mark(name){
   const record={name,play,raw,cp,dm,state:state(),steps:[...steps],choose,walk,actions};
   visit(record);
   if(name===stop)return record;
 }
 function start(reader){
   bind(reader);
   commit({op:'new',draft:K.party(K.defaults('fighter'),K.defaults('cleric')),seed});
   choose(a=>a.op==='follow');
   choose(a=>a.op==='go');
 }
 const live=dm;
 if(prior){dm.withPreviousSurvey(start);bind(live)}else start(dm);
 let result=mark('house');if(result)return result;
 choose(a=>a.op==='go'&&a.destination==='street');
 assert.deepEqual(where(),a.action);
 const trail=new Set(src.land.trail),road=new Set(src.land.road);
 for(const [label,xy,allowed] of [['gate',a.action],['approach',a.approach],['west',a.west],
   ['woods',a.woods,trail],['bank',a.bank,trail],['near',a.near,trail],['deck',a.deck],['far',a.far],
   ['back',a.near],['road',a.west,road],['return',a.action]]){
   walk(xy,allowed?q=>allowed.has(String(q))||String(q)===String(xy):undefined);
   result=mark(label);if(result)return result;
 }
 choose(a=>a.op==='go'&&dm.linkAnchor(a.target)==='e7',false);
 assert(current().pending);
 result=mark('pending');if(result)return result;
 choose(a=>a.op==='confirm');
 assert(!member().ambient);
 return mark('inside')??{play,raw,cp,steps,dm};
}
module.exports={journey,route,reader,play};
if(require.main===module){
 const result=journey({visit({name,cp,state,dm,steps}){
   if(name==='near')require('./open-world-combat.cjs').test(state.play);
   if(name==='gate')require('./open-world-time.cjs').test(state.play);
   const v=dm.view(state);
   if(state.play.journey)assert.equal(state.play.journey.state.time,state.play.clock);
   console.log(name,steps.length,cp.revision,v.place,state.play.clock);
 }});
 const {state,head}=result.cp.snapshot;
 assert.deepEqual(reader().restore(structuredClone(state),head),state);
 console.log('Round trip',result.cp.digest);
}
