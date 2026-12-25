'use strict';
// Host-only handoff into the pinned ordinary session. No client entry point.
// The normal reader writes both receipts, including its own history, effects
// and awards. An interrupted handoff stays at the native confirmation step.
const {prepare}=require('./spell-house-return.cjs');
const {DMLink:L}=require('./game-runtime.cjs');
const check=x=>{if(!x)throw Error('House handoff changed.')};
function transfer({dm,ordinary,head,library,reader,session,operation,width}){
  check(L.hex(operation,32)&&[320,390].includes(width)&&typeof session.hasReceipt==='function');
  const {play,revision}=ordinary.play;
  const resume=()=>session.handle({op:'resume',play,width});
  const view=resume();
  check(view.revision>=revision&&view.revision<=revision+2);
  // The isolated receipt is only a proposal. Reconstruct the exact two
  // native actions and both expected heads before issuing any writes.
  const result=prepare({dm,ordinary,head,library}).finish(reader,head);
  const steps=dm.steps(result.ordinary),actions=result.ordinary.play.history.slice(revision);
  check(steps.length===revision+2&&actions.length===2&&steps.at(-1).head===result.head);
  const heads=[head,steps[revision].head,result.head];
  const operations=actions.map(({id},i)=>L.digest(['spell-return-1',play,head,operation,i,id]).slice(0,32));
  let current=view;
  for(let i=0;i<=2;i++){
    const index=revision+i;
    if(i&&current.revision>=index)check(session.hasReceipt(play,index,operations[i-1]));
    if(current.revision>index)continue;
    check(current.revision===index&&current.stamp===L.digest([play,index,heads[i]]));
    if(i===2)return current;
    const choice=actions[i].id;
    check(current.actions.some(a=>a.id===choice));
    current=session.handle({op:'choose',play,width,stamp:current.stamp,choice,operation:operations[i]});
  }
  throw Error('Incomplete House handoff.');
}
module.exports=Object.freeze({transfer});
