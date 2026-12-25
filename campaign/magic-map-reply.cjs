'use strict';
// Wrap the existing synchronous authenticated serializer once. Optional
// presentation versions never reach the ordinary game command.
// The desktop can optionally publish restricted personal bindings during
// preview. Keep only current-request results, never the DM or play.
const {AsyncLocalStorage}=require('node:async_hooks');
const map=require('./magic-map.cjs');
const {personal}=require('./magic-map-personal.cjs');
const current=new AsyncLocalStorage();
const stage=require('./magic-map-stage.cjs');
function begin(view,state,before,dm){
  return stage.begin(current.getStore(),view,state,before,dm);
}
function observe(view,state,before,dm){
  const request=current.getStore();
  if(!request?.open)return;
  request.rows=personal(view,state,before,dm);
  stage.observe(request,view,state,before,dm);
}
const encounter=require('./magic-map-encounter.cjs');
function combat(view,state,before,dm,width){
  encounter.observe(current.getStore(),view,state,before,dm,width);
}
function wrap(playReply){
  return function reply(session,id,q){
    if(!Object.hasOwn(q,'magicMap')&&!Object.hasOwn(q,'magicBattle'))return playReply(session,id,q);
    const {magicMap,magicBattle,...ordinary}=q;
    const capabilities=map.negotiate(q);
    if(!capabilities.magicMap)return playReply(session,id,ordinary);
    const peer={...capabilities,magic:q.magic,orbit:q.orbit,floor:q.floor};
    const facade={handle(...args){
      const request={open:true,rows:[],magicBattle:magicBattle===1&&peer.magicBattle===1};
      try{
        const view=current.run(request,()=>session.handle(...args));
        if(request.encounter)return encounter.deliver(request,view,peer);
        return stage.deliver(request,view,peer);
      }finally{
        request.open=false;
        request.rows=[];
        delete request.stage;delete request.battle;delete request.encounter;
      }
    }};
    return playReply(facade,id,ordinary);
  };
}
module.exports=Object.freeze({wrap,begin,observe,combat,negotiate:map.negotiate});
