// Paired replays of fresh synthetic histories against the current reader.
// Keep every checkpoint, choice, projection, and error out of public output.
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {isDeepStrictEqual:eq}=require('node:util');
const {route}=require('./overnight-progression-route.cjs');
const {paired}=require('./production-desktop43.cjs');
const desktop=require('../campaign/session-desktop40.cjs'),journal=require('../campaign/session-journal40.cjs');
const {Characters:C}=require('../campaign/game-runtime.cjs'),House=require('../campaign/dm-house43.cjs');
let stage='fixture',step=0;
function check(ok){if(!ok)throw Error('Progression comparison held')}
function backupTools(dir){
 for(const name of ['campaign/session-backup40.cjs','campaign/session-journal40.cjs',
   'campaign/session-rule-preferences.cjs','game/optional-rules.js']){
   const dest=path.join(dir,name);
   fs.mkdirSync(path.dirname(dest),{recursive:true});
   fs.copyFileSync(path.resolve(__dirname,'..',name),dest);
 }
 return require(path.join(dir,'campaign/session-backup40.cjs'));
}
async function run(mode){
 stage='fixture';step=0;
 const j=route(mode,'tarocchi','pugilist');
 const {play,seed,partyBuild:draft}=j.start,width=mode==='first'?320:390;
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'progression-'));
 const src=path.join(dir,'private','host');
 const checkpoints=new Map(['tactical','before','decision','pending','resolved','returning','terminal','after']
   .map(k=>[j[k].state.play.revision,k]));
 let store,send,view,reads=0,refusals=0,comparisons=0,dropped=0,old;
 const members=['hero','ally'],claims={hero:0,ally:0};
 const resume=()=>send({op:'resume',play,width});
 const prior={play:'f'.repeat(32),width,op:'resume'};
 async function open(folder=src){
   store?.close();const dm=House.open();check(dm.revision===j.dm.revision);
   const pinned={...dm,start:q=>dm.start({...q,seed})};
   store=desktop.openCampaigns(folder,pinned,C.house43);
   send=await paired(store);
 }
 async function cold(folder=src){
   stage='cold';const expected=view;
   await open(folder);view=await resume();reads++;
   check(view.revision===step&&(!expected||eq(view,expected)));
 }
 function record(){
   const db=journal.open(src);
   try{return db.read(play)}finally{db.close()}
 }
 function compare(key){
   stage='checkpoint '+key;
   const {revision,snapshot:s}=record(),point=j[key];
   check(step===revision&&s.head===point.head&&eq(s.state,point.state));
   // The reference ran uninterrupted, independently of SQLite and the
   // desktop. Compare the authenticated state and both personal ledgers.
   const replay=j.dm.restore(s.state,point.head),visible=j.dm.view(replay);
   check(visible.actor===view.actor&&eq(visible.actions.map(a=>a.id),view.actions.map(a=>a.id)));
   check(eq(view.journal,visible.journal.map(e=>e.line)));
   for(const id of members){
     const a=j.dm.member(replay,id),e=s.effects.actors[id],award=replay.play.awards.members[id];
     check(e.level===a.level&&award.level===a.level&&!!e.pending===!!award.queue.length);
     const events=s.effects.events.filter(r=>r.kind==='claim'&&r.target===id);
     check(events.length===claims[id]&&events.every((r,i)=>r.level===i+2));
     if(view.actor===id)check(view.sheet.level===a.level&&view.sheet.hp===a.hp&&eq(view.sheet.slots,a.slots));
   }
   if(key==='terminal')check(!view.outcome&&!!view.advance);
   if(key==='after')check(view.outcome&&!view.actions.length&&!view.chart&&!view.paused);
   comparisons++;
 }
 try{
   fs.mkdirSync(path.join(dir,'private'),{mode:0o700});
   stage='opening';await open();
   stage='legacy';old=await send({...prior,op:'new',draft:C.defaults('fighter')});
   stage='new';view=await send({op:'new',play,width,draft});
   for(const command of j.commands){
     stage='offer';
     check(view.revision===step&&view.actions.some(a=>a.id===command.id));
     const who=view.actor,q={op:'choose',play,width,stamp:view.stamp,choice:command.id,
       operation:(step+1).toString(16).padStart(32,'0')};
     if(command.advance){
       stage='advance';
       check(view.advance&&!view.advance.draft.ally);
       let a=C.creator2.actor(view.advance.draft,who);
       for(const previous of view.advance.advances)a=C.growth.apply(a,previous);
       const level=a.level+1,picks=C.house43.level(a,level).picks;
       check(eq({level,picks},command.advance)&&level===claims[who]+2);
       q.advance={level,picks};
     }
     const lose=!!q.advance&&who==='hero';
     stage='encrypted submission';
     view=await send(q,lose);step++;
     if(lose){
       dropped++;
       await cold();
       stage='duplicate';
       let refused=false;
       try{store.handle(q)}catch{refused=true}
       check(refused&&eq(view,await resume()));refusals++;
     }
     if(q.advance){
       check(view.actor===who&&view.sheet.level===q.advance.level&&!view.advance);
       claims[who]++;
     }
     const key=checkpoints.get(step);
     if(key){
       compare(key);
       if(['before','pending','resolved','terminal'].includes(key))await cold();
     }
   }
   check(comparisons===8&&members.every(k=>claims[k]===2)&&j.after.state.play.awards.stage===2);
   check(eq(old,await send(prior)));
   stage='backup';store.close();store=null;
   const api=backupTools(dir),receipt=await api.backup('private/host','route');
   check(eq(receipt,await api.restore('route','private/copy')));
   await cold(path.join(dir,'private','copy'));check(eq(old,await send(prior)));
   console.log(JSON.stringify({reader:j.dm.revision,width,decisions:step,claims,comparisons,dropped,refusals,
     cold:reads,priorEdition:1,backup:1,terminal:true}));
   return {start:j.start,head:j.after.head,outcome:j.after.state.play.resolution};
 }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
(async()=>{
 const a=await run('first'),b=await run('second');
 stage='comparison';check(eq(a.start,b.start)&&a.head!==b.head&&a.outcome!==b.outcome);
 console.log('PASS two distinct local results from the same starting party.');
})().catch(e=>{
 const line=e.stack.match(/[A-Za-z0-9-]+[.]c?js:[0-9]+/g)?.slice(0,6);
 console.error('Progression held',stage,step,line);process.exitCode=1;
});
