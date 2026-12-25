'use strict';
// Send a reviewed intention into the native confirmation. Paid native and
// isolated rolls can use different dice streams (notably Magic Missile).
// Only the ordinary decision may draw dice, award a victory or spend.
const {match}=require('./spell-house-intent.cjs');
const {DMLink:L}=require('./game-runtime.cjs');
const {edition}=require('./spell-build/bind.cjs');
const check=ok=>{if(!ok)throw Error('Room spell review changed.')};
function review({dm,ordinary,head,library,reader,session,operation,width}){
  check(library.edition===edition&&L.hex(operation,32)&&[320,390].includes(width));
  const {choice}=match({dm,ordinary,head,library,reader});
  const base=dm.restore(ordinary,head),{play,revision}=base.play;
  const pending=dm.choose(base,{head,id:choice});
  const next=dm.head(pending),request=L.digest(['battle-review-1',play,head,operation,choice]).slice(0,32);
  let view=session.handle({op:'resume',play,width});
  if(view.revision===revision){
    check(!view.pending&&view.stamp===L.digest([play,revision,head])&&view.actions.some(a=>a.id===choice));
    view=session.handle({op:'choose',play,width,choice,stamp:view.stamp,operation:request});
  }
  check(view.pending&&view.revision===revision+1&&view.stamp===L.digest([play,revision+1,next])&&
    session.hasReceipt(play,revision+1,request)&&view.actions.some(a=>a.verb==='confirm')&&
    view.actions.some(a=>a.verb==='cancel'));
  return view;
}
module.exports=Object.freeze({review});
