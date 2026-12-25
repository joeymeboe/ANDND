'use strict';
const assert=require('node:assert/strict');
const lib=require('../../../campaign/shared-world/index.cjs');
const {play,seed,partyBuild}=require('./journey53.cjs');
const open=()=>require('../../../campaign/dm-house43.cjs').open();
function fixture(opts={},dm=open()){
 const input={play,seed,partyBuild,campaign:'mine',...opts};
 let state=dm.start(input);
 const content=lib.catalog(),commands=[];
 const scene=()=>dm.scene(state),offers=()=>scene().actions;
 function act(a,advance){
  assert(a?.id,'Missing action');
  state=dm.choose(state,{id:a.id,head:dm.head(state),...(advance?{advance}:{})});commands.push(a.id);
  if(state.play.pending)act(offers().find(v=>v.op==='confirm'));
 }
 function reach(key){
  const find=()=>offers().find(v=>v.target===key||v.destination===key);
  const offer=find();assert(offer,'Missing approach '+key);
  const s=state.play,m=s.members[s.actor],node=content.nodes[m.place];
  const anchor=node.env.anchors[offer.op==='go'?dm.linkAnchor(offer.target):offer.target];
  const goal=node.at(anchor.at),paths=new Map([[String(m.position),[]]]),queue=[m.position];
  for(const p of queue){
   if(String(p)===String(goal))break;
   for(const v of node.byAt.get(String(p)).neighbors)if(!paths.has(String(v))){
    paths.set(String(v),[...paths.get(String(p)),v]);queue.push(v);
   }
  }
  for(const p of paths.get(String(goal))){
   act(offers().find(v=>v.op==='step'&&String(v.target)===String(p)));
   if(state.play.fight||state.play.ending)return;
  }
  act(find());
 }
 function train(edit=()=>{}){
  const C=require('../../../campaign/game-runtime.cjs').Characters;
  act(offers().find(a=>a.op==='prepare'));
  for(const k of ['hero','ally']){
   if(state.play.actor!==k)act(offers().find(v=>v.op==='switch'));
   let action;
   while((action=offers().find(v=>v.op==='advance'))){
    const a=state.play.sheets[k],level=a.level+1;
    const step={level,picks:C.house43.level(a,level).picks};edit(a,step);act(action,step);
   }
  }
  act(offers().find(v=>v.op==='switch'));
 }
 function resume(){
  const head=dm.head(state);
  state=dm.restore(JSON.parse(JSON.stringify(state)),head);
  assert.equal(dm.head(state),head);dm.verifiedEffects(state);
 }
 return {input,dm,get state(){return state},offers,scene,act,reach,train,commands,resume};
}
module.exports={fixture};
if(require.main===module){
 const f=fixture();
 f.reach('mine-den-patrol-charge');
 console.log(f.state.play.fight?.hp,f.state.play.ending,f.commands.length,f.offers().slice(0,4));
 f.resume();
}
