'use strict';
// All commands come from the live registered reader. Only these tests see
// source addresses. The offline phone and all of its writes stay in memory.
const assert=require('node:assert/strict');
const load=name=>require('../../campaign/'+name+'.cjs');
const {generation}=load('offline/pack/read');
const {Characters}=load('game-runtime');
const K=Characters.house43.creator;
const source=load('dm-house-sources43').sources();
const rooms=source.rules.rooms;
const play='c'.repeat(32);

function session(seed=3,raw=null,draft=null,dm=load('dm-house43').open()){
 const engine=load('offline/sync/engine').bind(dm,generation);
 const phone=load('offline/sync/phone').open({dm,generation,store:{
   read(id){assert.equal(id,play);return raw},
   write(id,before,value){assert(id===play&&before===raw);raw=value}
 }});
 let cp,current;
 function commit(command){
   const operation=((cp?.revision??-1)+1).toString(16).padStart(32,command.op==='rules'?'a':'0');
   return cp=phone.commit({play,width:390,operation,...command});
 }
 if(raw){
   cp=phone.checkpoint(play,proof=>{current=proof});
   current={cp,...current};
 }
 else{
   const mystic=K.adjust({...K.adjust({...K.defaults('mystic'),origin:'Elf'}),
     picks:{'mystic-order':['faceless'],'mystic-disciplines':['exp-soul-reaper']}});
   commit({op:'new',draft:draft??K.party(mystic,{...mystic,name:'Testa'}),seed});
 }
 const read=()=>{if(current?.cp!==cp)current={cp,...engine.inspect(cp)};return current};
 const offers=()=>dm.scene(read().state).actions;
 function choose(match){
   const action=offers().find(match);
   assert(action,'Missing required setup choice at decision '+cp.revision);
   commit({op:'choose',stamp:read().stamp,choice:action.id,routine:0});
   if(read().state.play.pending)choose(a=>a.op==='confirm');
 }
 const go=name=>choose(a=>a.op==='go'&&rooms[a.destination].name===name);
 const fast=()=>commit({op:'rules',stamp:read().stamp,values:{fastRun:true},revision:0});
 return {dm,phone,commit,offers,choose,go,read,fast,get raw(){return raw},get state(){return read().state.play}};
}
module.exports={session,play,source};
