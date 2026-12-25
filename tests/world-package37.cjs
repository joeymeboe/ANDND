// No active profile, production writer, network, Android or browser.
// Keep all private receipt paths, projections and errors in memory.
'use strict';
const a=require('node:assert/strict');
const {route}=require('./production-source/party-decisions31.cjs');
const {tag}=require('./production-source/route-matrix.cjs');
const {fingerprint}=require('../campaign/rules-expansion/record.cjs');
const {Area:A,AreaPlay:P,AreaStore:V,Square:S}=require('../campaign/game-runtime.cjs');
const {access}=require('../private/campaigns/production-maps/access31.cjs');
const {open,revision}=require('../campaign/room-package37.cjs');
let phase=0;
async function run(){
 const area=A.read(JSON.stringify(access().area));
 const rows=[];
 for(const i of [0,1])route(i,(current,proposal)=>{
   if(!proposal.receipt)return;
   const {route,...travel}=proposal.action;
   const {play,position}=current,slot={area,play,board:null,draft:''};
   rows.push({head:{slot,actor:play.actor,head:tag(slot),position,positionHead:tag(position),travel,mode:'read'},
     proposal,width:i?390:320});
 });
 a.equal(rows.length,82);
 let head,visits=0,checked=0,disabled=0,held=0,refused=0;
 const actions=new Set(),places=new Set(),routes=new Set();
 const latest=()=>head;
 const pkg=open('editor',latest);
 const archive=require('../private/campaigns/production-maps/package37.cjs').load('editor');
 const frames=[...archive.archived.values()];
 const signatures=frames.map(f=>JSON.stringify([f.projection,f.receipt]));
 const closures=new Map();
 let inactive=null;
 const usable=[];
 const blank={paused:true,frame:null,ticket:null,chart:null,permissions:[]};
 const refuse=async fn=>{await a.rejects(fn);refused++};
 const deny=fn=>{a.throws(fn);refused++};
 deny(()=>open('player',latest));
 for(const [j,{head:current,proposal,width}] of rows.entries()){
   phase=j+1;
   head=current;
   const view=await pkg.capture(width);
   a(!view.paused&&view.ticket&&view.frame);
   const {frame}=view;
   a.equal(view.chart,null);a.deepEqual(view.permissions,[]);
   a.deepEqual(Object.keys(frame).sort(),['actors','height','portals','views','width']);
   a.equal(frame.width,width);a.equal(frame.views.length,2);
   a(frame.views.every(v=>v.image.startsWith('data:image/png;base64,')));
   const {position,actor,slot}=head,place=position.party[actor].place;
   const reader=P.options(area,slot.play);
   const choice=reader.findIndex(v=>v.verb==='go'&&v.id===proposal.action.route);
   const record=archive.api.scene.places.get(place);
   const expected=record.links.find(l=>l.route===proposal.action.route);
   a(expected);places.add(place);
   const signature=JSON.stringify([fingerprint(frame),fingerprint(proposal.receipt)]);
   a.equal(signature,signatures[j]);
   const rec=frames[j];
   const inactiveIndex=frame.portals.findIndex(p=>!p.available);
   if(inactiveIndex>=0&&!inactive)inactive={current,width,inactiveIndex};
   const key=tag([place,proposal.action.route]);
   if(!closures.has(key))closures.set(key,tag([expected.to,proposal.action.route]));
   if(!usable.length||j===41)usable.push({current,width,rec});
   const chosen=frame.portals[rec.portal];
   a(chosen.available);
   a.equal(chosen.steps.length,proposal.receipt.steps.length);
   const result=pkg.recheck(view.ticket,rec.portal);
   a.equal(result.index,choice);
   a.equal(result.positionHead,current.positionHead);a.equal(result.receipt,rec.receipt);
   a.equal(result.mode,proposal.receipt.segment.mode==='named'?'review-named':'review-approach');
   a.equal(result.chart,null);a.deepEqual(result.permissions,[]);
   a.equal(tag(current.slot),current.head);
   a.equal(tag(current.position),current.positionHead);
   deny(()=>pkg.recheck(view.ticket,rec.portal));
   if(result.mode==='review-named')held++;
   actions.add(tag([place,proposal.action.route]));
   routes.add(proposal.action.route);
   visits++;checked+=frame.portals.length;disabled+=frame.portals.filter(p=>!p.available).length;
 }
 a.equal(places.size,16);a.equal(actions.size,32);a.equal(routes.size,16);
 a.equal(held,10);a.equal(checked,242);
 a.equal(disabled,29);
 for(const [key,opposite] of closures)a.equal(closures.get(opposite),key);
 // Cold editor reconnects never accept a ticket issued by the first panel.
 phase=83;
 head=rows[0].head;
 const {current,width,rec}=usable[0];
 const another=open('editor',latest);
 const [one,two]=await Promise.all([pkg.capture(width),another.capture(width)]);
 a.deepEqual(one.frame,two.frame);a.notEqual(one.ticket,two.ticket);
 deny(()=>another.recheck(one.ticket,rec.portal));
 another.close();
 deny(()=>another.recheck(two.ticket,rec.portal));
 await refuse(()=>pkg.capture(392));
 deny(()=>pkg.recheck(one.ticket,rec.portal));
 for(const k of ['head','positionHead']) {
   head={...current,[k]:'0'.repeat(64)};
   await refuse(()=>pkg.capture(width));
 }
 head={...current,actor:'unknown'};
 await refuse(()=>pkg.capture(width));
 head={...current,travel:{...current.travel,mode:'infer'}};
 await refuse(()=>pkg.capture(width));
 head={...current,mode:'board'};
 await refuse(()=>pkg.capture(width));
 phase=84;
 // No newly guessed room or occupancy, even when the hypothetical edited
 // position is structurally plausible and a local hash has been recomputed.
 const position={...current.position,revision:current.position.revision+1};
 head={...current,position,positionHead:tag(position)};
 a.deepEqual(await pkg.capture(width),blank);
 head=current;
 const stale=await pkg.capture(width);
 head=rows[1].head;
 deny(()=>pkg.recheck(stale.ticket,rec.portal));
 head=current;
 const priorPosition=await pkg.capture(width);
 head={...current,position,positionHead:tag(position)};
 deny(()=>pkg.recheck(priorPosition.ticket,rec.portal));
 head=current;
 const inflight=pkg.capture(width);
 head=rows[1].head;
 a.deepEqual(await inflight,blank);
 head=current;
 const cancelled=pkg.capture(width);
 pkg.close();
 a.deepEqual(await cancelled,blank);
 const first=pkg.capture(width),second=pkg.capture(width);
 a.deepEqual(await first,blank);
 a.deepEqual((await second).frame,one.frame);
 head=inactive.current;
 const locked=await pkg.capture(inactive.width);
 deny(()=>pkg.recheck(locked.ticket,inactive.inactiveIndex));
 phase=85;
 // A quiet board can have the same reader decision as the active front
 // panel. Its map cannot call through a previously opened room control.
 const atEncounter=rows.find(({head:{slot}})=>{
   const v=P.view(area,slot.play);
   return v.encounter&&v.together;
 });
 a(atEncounter);
 head=atEncounter.head;
 const readerView=await pkg.capture(atEncounter.width);
 const slot={...head.slot,board:S.create(area.encounter.map,head.slot.play.seed,'wizard')};
 V.inspect(slot,true);a(!V.readerLocked(slot));
 a(P.options(area,slot.play).some(x=>x.verb==='go'));
 head={...head,slot,head:tag(slot),mode:'board'};
 a.deepEqual(await pkg.capture(atEncounter.width),blank);
 deny(()=>pkg.recheck(readerView.ticket,0));
 head={...head,mode:'read'};
 a.deepEqual(await pkg.capture(atEncounter.width),blank);
 pkg.close();
 console.log('PASS',revision,'restricted package');
 console.log('PASS',visits,'restores,',places.size,'models,',actions.size,'directions,',held,'named transfers,',checked,'targets,',disabled,'inactive,',refused,'refusals');
 console.log('PASS cold open, slot and position replacement, quiet board, cancelled and overlapping renders, disabled selection and ticket replay');
 console.log('HOLD offline reviewed frames only. Chart null, no placements, movement grants, new visibility or writer.');
}
run().catch(e=>{
 const at=String(e.stack).split('\n').flatMap(s=>s.match(/(?:world-package37|room-package37|package37|room-discovery35|room-checkpoint31)\.cjs:\d+/g)||[]);
 console.error('HALT restricted room package',phase,e.name,at.slice(0,5).join(' '));process.exitCode=1;
});
