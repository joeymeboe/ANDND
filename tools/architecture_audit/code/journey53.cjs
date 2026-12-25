'use strict';
const path=require('node:path'),fs=require('node:fs');
const {Characters:C}=require('../../../campaign/game-runtime.cjs'),K=C.house43.creator;
const load=()=>require('../../../campaign/dm-house43.cjs').open();
const play='b'.repeat(32),seed=7,partyBuild=K.party(K.defaults('mystic'),K.defaults('pugilist'));
function fixture(dm=load(),durable=false){
 let cp,raw=null,phone,state,sequence=0;
 const operation=()=> (++sequence).toString(16).padStart(32,'0');
 if(durable){
  const {generation}=require('../../../campaign/offline/pack/read.cjs');
  phone=require('../../../campaign/offline/sync/phone.cjs').open({dm,generation,store:{
   read:id=>{if(id!==play)throw Error('Unexpected play');return raw},
   write:(id,before,data)=>{if(id!==play||before!==raw)throw Error('Stale CAS');raw=data}
  }});
  if(typeof durable==='string'){
   raw=durable;cp=phone.checkpoint(play);sequence=cp.revision+1;
   state=dm.restore(cp.snapshot.state,cp.snapshot.head);
  }else{
   cp=phone.commit({op:'new',play,seed,width:390,operation:operation(),draft:partyBuild});
   state=cp.snapshot.state;
  }
 }else state=dm.start({play,seed,partyBuild});
 const scene=()=>dm.scene(state),offers=()=>scene().actions;
 function choose(query){
  const c=offers().find(typeof query==='string'?a=>a.op===query:query);
  if(!c)throw Error('Missing '+query+' at '+scene().place+' '+offers().map(a=>a.op+' '+(a.op==='subject'?a.target:'')).join());
  if(phone){
   const stamp=require('../../../campaign/decision-stamp.cjs')(require('../../../campaign/game-runtime.cjs').DMLink.digest([play,state.play.revision,dm.head(state)]));
   cp=phone.commit({op:'choose',play,width:390,operation:operation(),choice:c.id,stamp,routine:0});
   state=cp.snapshot.state;
  }else state=dm.choose(state,{id:c.id,head:dm.head(state)});
  if(state.play.pending)choose('confirm');
  return scene();
 }
 function resume(){const prior=dm.head(state);state=dm.restore(JSON.parse(JSON.stringify(state)),prior);dm.verifiedEffects(state)}
 return {dm,get raw(){return raw},get state(){return state},scene,offers,choose,resume};
}
module.exports={fixture,play,seed,partyBuild};
if(require.main===module){
 const f=fixture(),{choose,scene,resume}=f;
 choose('follow');choose('go');
 console.log('prior',scene().place,scene().position,scene().actions.filter(a=>a.op==='go').map(a=>a.destination));
 resume();choose(a=>a.destination==='street');
 console.log('arrival',scene().place,scene().position,scene().actions.length);
 resume();
}
