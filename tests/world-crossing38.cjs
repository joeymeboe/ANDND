// Frozen order review only. No Android, active plays, service or output files.
'use strict';
const a=require('node:assert/strict');
const {route}=require('./production-source/party-decisions31.cjs');
const {tag}=require('./production-source/route-matrix.cjs');
const {load}=require('../campaign/production-source/intro-next-handoff.cjs');
const {Area:A}=require('../campaign/game-runtime.cjs');
const {fingerprint,digest}=require('../campaign/rules-expansion/record.cjs');
const {open}=require('../campaign/room-crossing38.cjs');
let phase=0;
function fixtures(){
 const source=require('../private/campaigns/production-maps/package37.cjs').load('editor');
 const frames=[...source.archived.values()];
 // The movement checkpoint belongs to the accepted reader, distinct from
 // the geometry review basis used for the two local branch comparisons.
 const fs=require('node:fs'),path=require('node:path');
 const pin='ae8cce08d6a45cb9bf46c15c3a380284deb0665e345f4131d933f5bec1db1fea';
 const file=path.resolve(__dirname,'../private/campaigns/production-source/connection-'+pin+'.json');
 const stat=fs.lstatSync(file);
 a(stat.isFile()&&stat.uid===process.getuid()&&!(stat.mode&0o077)&&stat.nlink===1&&fs.realpathSync(file)===file);
 const receiptBytes=fs.readFileSync(file);
 a.equal(digest(receiptBytes),pin);
 const {basis}=JSON.parse(receiptBytes).attachments;
 const area=A.read(source.inputs[0]),owner=load(),rows=[];
 for(const order of [0,1]){
   const trial='ab'[order].repeat(24);
   let cursor=0,previous='opening';
   route(order,(state,proposal)=>{
     if(!proposal.receipt)return;
     const ordinal=order*41+cursor,frame=frames[ordinal];
     const {play,position}=state,action=proposal.action,slot={area,play,board:null,draft:''};
     const mode=proposal.receipt.segment.mode==='named'?'review-named':'review-approach';
     const {proof,next}=owner.visit(ordinal,state,action,mode);
     const checkpoint={cursor,key:tag([basis,trial,cursor,previous])};
     const head=tag(slot),stamp=tag([head,position,order,cursor,checkpoint]);
     const current={slot,head,actor:play.actor,position,stamp,order,cursor,action,checkpoint,previous};
     const following=tag([proof,tag(state),tag(next)]);
     const expected={cursor:cursor+1,key:tag([basis,trial,cursor+1,following])};
     const receipt=fingerprint(proposal.receipt);
     a.equal(frame.receipt,receipt);
     const candidate={play:tag(next.play),position:tag(next.position),receipt,expected,previous:following};
     const sample={current,candidate,mode:'read',positionHead:tag(position),viewRevision:ordinal+1};
     const gate=area.routes.find(q=>q.id===action.route).needs?.length>0;
     rows.push({sample,frame,gate,named:mode==='review-named'});
     previous=following;cursor++;
   });
   a.equal(cursor,41);
 }
 return rows;
}
async function main(){
 const rows=fixtures(),blank={paused:true,frame:null,ticket:null,chart:null,permissions:[]};
 let snapshot=rows[0].sample,reads=0,refused=0,closed=0,checked=0,named=0,guarded=0;
 let wrong=false,inactive=false,anchors=0;
 const latest=()=>{reads++;return snapshot};
 const deny=fn=>{a.throws(fn,/^Error: Unavailable room comparison\.$/);refused++};
 const shut=async editor=>{a.deepEqual(await editor.capture(),blank);closed++};
 const editor=open('editor',latest);
 deny(()=>open('player',latest));
 const first=rows[0],original=first.sample,choice=first.frame.portal;
 // Invalidate pending frames if another render, a cancellation or an
 // authenticated head change arrives while the checkpoint is being read.
 phase=1;
 const pending=editor.capture();editor.discard();a.deepEqual(await pending,blank);closed++;
 const early=editor.capture();snapshot=rows[1].sample;a.deepEqual(await early,blank);closed++;
 snapshot=original;
 const older=editor.capture(),newer=editor.capture();
 a.deepEqual(await older,blank);closed++;
 const active=await newer;
 a(active.frame);editor.discard();deny(()=>editor.activate(active.ticket,choice));
 const reopened=open('editor',latest);
 const local=await reopened.capture();
 deny(()=>editor.activate(local.ticket,choice));
 reopened.discard();
 deny(()=>reopened.activate(local.ticket,choice));
 const invalid='f'.repeat(64);
 // A supported shape with the wrong predicted outcome has to fail at
 // selection time, even if both observations came from the same source.
 phase=2;
 for(const patch of [{play:invalid},{position:invalid},{previous:invalid},{receipt:invalid},
    {expected:{cursor:1,key:invalid}}]){
   snapshot={...original,candidate:{...original.candidate,...patch}};
   const held=await editor.capture();a(held.frame);
   deny(()=>editor.activate(held.ticket,choice));
   deny(()=>editor.activate(held.ticket,choice));
 }
 phase=3;
 for(const patch of [{viewRevision:original.viewRevision+1},{mode:'board'},{positionHead:invalid},
     {candidate:rows[1].sample.candidate},{current:rows[1].sample.current},
     ...[{head:invalid},{actor:'unknown'},{stamp:invalid},{cursor:1},{order:1},
         {previous:invalid},{checkpoint:{key:invalid,cursor:0}},
         {action:rows[1].sample.current.action},{position:rows[1].sample.current.position}]
        .map(p=>({current:{...original.current,...p}}))]){
   snapshot=original;
   const shown=await editor.capture();a(shown.frame);
   snapshot={...original,...patch};
   deny(()=>editor.activate(shown.ticket,choice));
   snapshot=original;
   deny(()=>editor.activate(shown.ticket,choice));
 }
 for(const partial of [{mode:'board'},{positionHead:invalid},{current:{...original.current,stamp:invalid}}]){
   snapshot={...original,...partial};await shut(editor);
 }
 // Exercise every frame here because the fixed checkpoint and the ordinal
 // of the projected portal are independent of the reader's option index.
 for(const [index,{sample,frame,gate,named:isNamed}] of rows.entries()){
   phase=100+index;snapshot=sample;
   const before=tag(snapshot);
   const {current:h,candidate:c}=snapshot;
   let shown=await editor.capture();
   a(shown.frame&&!shown.paused&&shown.chart===null&&!shown.permissions.length);
   a.equal(fingerprint(shown.frame),frame.projection);
   const alternative=shown.frame.portals.findIndex((p,i)=>p.available&&i!==frame.portal);
   const blocked=shown.frame.portals.findIndex(p=>!p.available);
   if(alternative>=0&&!wrong){
     deny(()=>editor.activate(shown.ticket,alternative));wrong=true;
     shown=await editor.capture();
   }
   if(blocked>=0&&!inactive){
     deny(()=>editor.activate(shown.ticket,blocked));inactive=true;
     shown=await editor.capture();
   }
   const n=reads;
   const result=editor.activate(shown.ticket,frame.portal);
   a.equal(reads,n+1);
   a.deepEqual(result,{play:c.play,position:c.position,previous:c.previous,expected:c.expected,permissions:[],chart:null});
   a.equal(tag(snapshot),before);
   if(h.cursor<40){
     const following=rows[index+1].sample.current;
     a.deepEqual(result.expected,following.checkpoint);
     a.equal(result.previous,following.previous);
   }
   deny(()=>editor.activate(shown.ticket,frame.portal));
   if(h.cursor===0)await shut(editor);
   if(h.cursor===[7,11][h.order])anchors++;
   if(isNamed)named++;
   if(gate)guarded++;
   checked++;
 }
 a(wrong&&inactive);
 a.deepEqual([checked,anchors,named,guarded],[82,2,10,4]);
 console.log('PASS',checked,'panel and checkpoint comparisons in two orders,',anchors,'continuation anchors,',named,'named and',guarded,'guarded');
 console.log('PASS',refused,'redacted refusals,',closed,'closed panels. Disabled and wrong visible choices, rotation, discard, supersession, position, checkpoint and candidate mismatches, cold tickets and repeats');
 console.log('HOLD authenticated desktop comparisons only. No publication, movement, chart, placement, new sight or regional authorization.');
}
module.exports={fixtures};
if(require.main===module)main().catch(e=>{
 const refs=String(e.stack).split('\n').flatMap(s=>s.match(/(?:world-crossing38|room-crossing38|dm-crossing|room-package37)\.cjs:\d+/g)||[]);
 console.error('HALT protected room comparison',phase,e.name,refs.slice(0,5).join(' '));process.exitCode=1;
});
