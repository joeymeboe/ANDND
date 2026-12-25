'use strict';
// Breakpoint for the actual house reader. Only synthetic builds and scratch
// operations. Do not print actions, state, witnesses, geometry or dice.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {isDeepStrictEqual:eq}=require('node:util');
const {paired}=require('./production-desktop43.cjs');
const desktop=require('../campaign/session-desktop40.cjs');
const {Characters:C}=require('../campaign/game-runtime.cjs'),K=C.creator2;
const House=require('../campaign/dm-house43.cjs');
const token=i=>i.toString(16).padStart(32,'0');
let stage='opening',revision;
const check=ok=>{if(!ok)throw Error('Comparison held')};
async function exercise(dir,width,play,draft){
  let store,send,view,operation=0,decisions=0,restores=0;
  const origin=K.members(draft);
  async function reopen(){
    store?.close();
    const dm=House.open();
    if(revision)check(revision===dm.revision);
    revision=dm.revision;
    store=desktop.openCampaigns(dir,dm);
    send=await paired(store);
  }
  const resume=()=>send({op:'resume',play,width});
  const verify=()=>{
    const actor=origin[view.actor],p=C.profile(actor);
    check(view.name===actor.name&&view.role===actor.cls&&view.sheet.level===1);
    check(eq(view.sheet.scores,actor.scores)&&eq(view.sheet.maxSlots,p.maxSlots));
    check(view.sheet.ac===p.ac&&view.sheet.max===p.maxHp);
    check(view.revision===decisions&&view.actions.length&&view.chart?.revision===view.revision);
    check(view.actions.every(a=>Object.keys(a).every(k=>['verb','id','label'].includes(k))));
  };
  async function cold(){
    await reopen();
    const prior=view;view=await resume();restores++;
    check(eq(prior,view));verify();
  }
  async function choose(verb,drop=false){
    stage='decision '+(decisions+1);
    const action=view.actions.find(a=>a.verb===verb);
    check(action);
    const q={op:'choose',play,width,stamp:view.stamp,choice:action.id,operation:token(++operation)};
    const next=await send(q,drop);decisions++;
    if(drop){
      await reopen();view=await resume();restores++;
      let denied=false;
      try{store.handle(q)}catch{denied=true}
      check(denied&&eq(view,await resume()));
    }else view=next;
    verify();
  }
  try{
    await reopen();
    stage='start';
    view=await send({op:'new',play,width,draft});verify();await cold();
    await choose('use');check(view.pending);await cold();
    await choose('cancel');check(!view.pending);await choose('use');await choose('confirm',true);
    await choose('go');check(view.pending);await choose('confirm');check(!view.pending);
    check(view.frame);await cold();
    await choose('switch');check(view.actor==='ally');await cold();
    await choose('switch');check(view.actor==='hero');await cold();
    return {decisions,restores};
  }finally{store?.close()}
}
async function run(){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-local-house-'));
  try{
    const nonHuman=(name,origin)=>K.adjust({...K.defaults('wizard'),origin,name});
    const groups=[K.party(K.defaults('fighter'),K.defaults('wizard')),
      K.party(nonHuman('Nia','Gnome'),nonHuman('Dara','Elf'))];
    const results=[];
    for(const [i,draft] of groups.entries()){
      draft.picks['note-ideals']=['story-note-kept-private'];
      results.push(await exercise(path.join(root,'journal'),[320,390][i],token(i+1),draft));
    }
    console.log('PASS paired development house',revision,'2 parties, 2 roles, 2 widths, active personal charts and frames, interrupted reviews, lost acknowledgments and stale retries.',results);
  }finally{fs.rmSync(root,{recursive:true,force:true})}
}
run().catch(e=>{
  const line=e.stack.split('\n').find(x=>x.includes('production-house-session43.cjs:'))?.match(/cjs:(\d+)/)?.[1];
  console.error('HOLD house check',stage,'test line',line);process.exitCode=1;
});
