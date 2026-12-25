'use strict';
// Only generated actors and temporary journals. No source text or dice logged.
require('./overnight-roll-public-stage.cjs');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {isDeepStrictEqual:same}=require('node:util'),assert=require('node:assert/strict');
const {Characters:C}=require('../campaign/game-runtime.cjs'),K=C.house43.creator;
const {playReply}=require('../campaign/session-zero44.cjs');
const desktop=require('../campaign/session-desktop40.cjs'),journal=require('../campaign/session-journal40.cjs');
const house=require('../campaign/dm-house43.cjs'),E=require('../campaign/dm-house-events43.cjs');
const R=require('../campaign/roll-public.cjs');
const play='e'.repeat(32),id='d'.repeat(32),token=n=>n.toString(16).padStart(32,'0');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'dice-review-')),dir=k=>path.join(root,k);
let phase='fixtures';
function launch(k){
 const dm=house.open(),db=desktop.openCampaigns(dir(k),dm),store=journal.open(dir(k));
 const send=(q,enhanced=true)=>JSON.parse(playReply(db,id,{play,width:320,...q,...(enhanced?{rolls:1}:{})})).view;
 return {dm,send,read:()=>store.read(play),close(){store.close();db.close()}};
}
function copy(from,to){
 fs.cpSync(dir(from),dir(to),{recursive:true});fs.chmodSync(dir(to),0o700);
}
const choose=(v,a,n)=>({op:'choose',operation:token(n),choice:a.id,stamp:v.stamp});
const resume={op:'resume'};
function setup(){
 const cleric=K.defaults('cleric');
 cleric.picks['class-cantrips']=['guidance','light','thaumaturgy'];
 const draft=K.party(K.adjust({...cleric,origin:'Elf'}),{...K.defaults('fighter'),name:'Tess'});
 const h=launch('seed');
 try{
   let v=h.send({op:'new',draft}),n=0;
   for(let i=0;i<3;i++){
     const go=v.actions.find(a=>a.verb==='go'&&a.label.startsWith('Go'));
     v=h.send(choose(v,go,++n));assert(!v.rollPrompt);
     v=h.send(choose(v,v.actions.find(a=>a.verb==='confirm'),++n));assert(!v.rollResult);
   }
   assert(v.actions.some(a=>a.verb==='check'));
 }finally{h.close()}
}
function exercise(mixed){
 const key=mixed?'mixed':'single',control=key+'-legacy';
 phase=key+' offer';copy('seed',key);
 let h=launch(key),legacy;
 try{
   let v=h.send(resume),n=100;
   const pick=a=>v=h.send(choose(v,a,++n));
   if(mixed){
     pick(v.actions.find(a=>a.label.startsWith('Guidance')));
     assert(!v.rollPrompt);pick(v.actions.find(a=>a.verb==='confirm'));
     assert(!v.rollResult);
   }
   const before=h.read();
   pick(v.actions.find(a=>a.verb==='check'));
   const stale=choose(v,v.actions.find(a=>a.verb==='confirm'),++n);
   assert.equal(v.rollPrompt.choice,stale.choice);
   pick(v.actions.find(a=>a.verb==='cancel'));assert(!v.rollPrompt&&!v.rollResult);
   assert.throws(()=>h.send(stale));
   assert.equal(h.read().snapshot.state.play.dice,before.snapshot.state.play.dice);
   pick(v.actions.find(a=>a.verb==='check'));
   const q=choose(v,v.actions.find(a=>a.verb==='confirm'),++n);
   assert.equal(v.rollPrompt.choice,q.choice);
   const pending=h.read();
   h.close();copy(key,control);
   h=launch(key);legacy=launch(control);
   assert(!legacy.send(resume,false).rollPrompt);
   assert(same(v,h.send(resume)));
   phase=key+' commit';
   assert.throws(()=>h.send({...q,face:20}));
   assert.throws(()=>h.send({...q,rolls:2},false));
   assert(same(h.read(),pending));
   const plain=legacy.send(q,false),actual=h.send(q),committed=h.read();
   const {rollResult:r,...rest}=actual;
   assert(same(plain,rest)&&same(committed,legacy.read()));
   assert.equal(committed.revision,pending.revision+1);
   assert(r&&r.dice.length===(mixed?2:1));
   assert.deepEqual(r.dice.map(d=>d.sides),mixed?[20,4]:[20]);
   assert.equal(r.total,r.modifier+r.dice.reduce((n,d)=>n+(d.kept?d.face:0),0));
   const state=h.dm.restore(committed.snapshot.state,committed.snapshot.head);
   const rows=h.dm.resolve(state,{play,edition:h.dm.revision,rules:h.dm.rules,...h.dm.steps(state).at(-1)});
   const result=rows.map(x=>x.data?.roll??x.data?.result??x.data).find(x=>x?.faces?.length);
   assert.deepEqual(r.dice.map(x=>x.face),[...result.faces,...Object.values(result.bonus||{})]);
   assert.equal(r.total,result.total);
   assert.deepEqual(Object.keys(r),['dice','modifier','total']);
   for(const d of r.dice)assert.deepEqual(Object.keys(d),['sides','face','kept','group']);
   phase=key+' recovery';
   h.close();h=launch(key);
   assert(same(h.send(q),actual));
   assert(same(h.send({...resume,rollOperation:q.operation}),actual));
   assert(same(h.send(resume),plain));
   assert(!h.send({...resume,rollOperation:token(900)}).rollResult);
   assert.throws(()=>h.send({...q,operation:token(901)}));
   assert.throws(()=>h.send({...q,choice:'other'}));
   assert(same(h.read(),committed));
   const switcher=actual.actions.find(a=>a.verb==='switch');
   assert(!h.send(choose(actual,switcher,++n)).rollResult);
   assert(!h.send({...resume,rollOperation:q.operation}).rollResult);
 }finally{h.close();legacy?.close()}
}
try{
 for(const [mode,kept] of [['advantage',[false,true]],['disadvantage',[true,false]]]){
   const r=R.checkResult({faces:[6,17],mode,total:mode==='advantage'?19:8,dc:900});
   assert.deepEqual(r.dice.map(d=>d.kept),kept);assert.equal(r.modifier,2);
 }
 const s={play,seed:1,dice:0};
 let lucky;
 for(let i=0;i<120&&!lucky;i++){
   const start=s.dice,faces=E.facesFor(s,2,true);
   if(s.dice-start===3)lucky=R.checkResult({faces,mode:'advantage',total:Math.max(...faces)});
 }
 assert(lucky&&lucky.dice.length===3&&lucky.dice.filter(d=>d.kept).length===1);
 assert(!R.checkResult({faces:[20],blackjack:true,mode:'normal',total:21}));
 phase='seed';setup();exercise(false);exercise(true);
 console.log('PASS single and assisted checks, identical legacy journals, cancellation, cold retry, status and actor fences, kept faces and Lucky.');
}catch(e){console.error('HOLD',phase,e.name,e.stack.match(/overnight-roll-public[^:]*:\d+/g));process.exitCode=1}
finally{fs.rmSync(root,{recursive:true,force:true})}
