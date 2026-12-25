'use strict';
// Read only the two archived Android QA runs. Re-derive every prefix from
// its recorded decisions, checking each old journal receipt before use.
const {DatabaseSync}=require('node:sqlite'),{createHash}=require('node:crypto');
const assert=require('node:assert/strict'),path=require('node:path');
function seed(dm,engine,journal,name='A',back=0,collect){
 if(dm.surveyVersion>=3)return dm.withPreviousSurvey(old=>seed(old,engine,journal,name,back,collect));
 assert(['A','B'].includes(name));
 const dir=name==='A'?'A-android-a':'B-android-b';
 const file=path.resolve(__dirname,'../private/death-house-playthrough/r1/runs',dir,'journal/sessions.sqlite3');
 const db=new DatabaseSync(file,{readOnly:true});
 let base,rows;
 try{
  base=JSON.parse(db.prepare('SELECT body FROM plays').get().body);
  rows=db.prepare('SELECT revision,operation,digest FROM receipts ORDER BY revision').all();
 }finally{db.close()}
 const {play,seed:rollSeed,history,partyBuild,creationRules}=base.state.play;
 assert(Number.isInteger(back)&&back>=0&&back<=history.length&&rows.length===history.length+1);
 let state=dm.start({play,seed:rollSeed,partyBuild,creationRules});
 const ledger=require('../campaign/session-effects43.cjs').bind({play,edition:dm.revision,rules:dm.rules},h=>dm.resolve(state,h));
 let effects=ledger.create(),snapshot;
 for(const {revision,operation,digest} of rows.slice(0,rows.length-back)){
  if(revision){
   state=dm.choose(state,{head:dm.head(state),...history[revision-1]},false);
   effects=ledger.append(effects,{revision,head:dm.head(state)});
  }
  snapshot={...base,head:dm.head(state),state,effects};
  assert.equal(createHash('sha256').update(JSON.stringify(snapshot)).digest('hex'),digest,String(revision));
  collect?.(revision,()=>engine.wrap(play,{revision,snapshot},{v:1,revision:0,values:base.initialRules?.values??{}}));
  if(journal){
   if(!revision)journal.create(play,snapshot);
   else journal.commit(play,revision-1,operation,snapshot);
  }
 }
 const revision=state.play.revision;
 const cp=engine.wrap(play,{revision,snapshot},{v:1,revision:0,values:base.initialRules?.values??{}});
 const {stamp}=engine.inspect(cp);
 return {play,revision,stamp,cp};
}
// Fork from a verified prefix using only offers made by the current reader.
function branch(engine,cp,mode,journal){
 const {play}=cp;
 const steps=mode==='survivor'?[0,0]:[0,1,0,'wait',0,...Array(6).fill('wait')];
 function act(match,advance){
  const {view,stamp}=engine.inspect(cp);
  const choice=view.actions.find(match)?.id;
  assert(choice,'missing '+mode+' choice at '+cp.revision);
  const operation=(cp.revision+1).toString(16).padStart(32,'f');
  const request={op:'choose',play,width:390,stamp,choice,operation,...(advance?{advance}:{})};
  cp=engine.entry(cp,request).next;
  journal?.commit(play,cp.revision-1,operation,cp.snapshot);
 }
 for(const step of steps){
  let index=step;
  act(a=>step==='wait'?a.label.startsWith('End turn'):a.verb==='go'&&index--===0);
  act(a=>a.verb==='confirm');
 }
 if(mode==='survivor'){
  const s=cp.snapshot.state.play,owner=s.sheets[s.actor],level=owner.level+1;
  const {picks}=require('../campaign/game-runtime.cjs').Characters.house43.level(owner,level);
  act(a=>a.verb==='advance',{level,picks});
 }
 const {view,stamp}=engine.inspect(cp);
 assert.equal(view.outcome,mode==='survivor'?'One survivor':'Defeat');
 return {play,revision:cp.revision,stamp,cp};
}
module.exports={seed,branch,...require('../campaign/offline/departure75.cjs')};
