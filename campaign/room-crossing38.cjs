'use strict';
// Desktop comparison only, after the host authenticates the active protected
// order and the independently retained candidate. This adapter never writes
// an arrival, remembers a character, or changes a reader checkpoint.
const {check,fields,integer,plain,digest}=require('./rules-expansion/record.cjs');
const {Area:A,AreaPlay:P}=require('./game-runtime.cjs');
const {open:room,revision}=require('./room-package37.cjs');
const {compare}=require('./dm-crossing.cjs');
const tag=x=>digest(A.canonical(x));
const unavailable=()=>new Error('Unavailable room comparison.');
const blank=()=>({paused:true,frame:null,ticket:null,chart:null,permissions:[]});
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const empty=v=>v.chart===null&&v.permissions.length===0;

function bind(role,latest){
 check(role==='editor'&&typeof latest==='function');
 let snapshot=null,active=null,epoch=0;
 // Both reviewers observe the same host snapshot for a given operation.
 // Keep the frozen command, indices and next-head comparisons off the panel.
 const dm=compare(role,()=>snapshot.current);
 const panel=room(role,()=>{
   const {mode,positionHead,current:{slot,head,actor,position,action}}=snapshot;
   const {route,...travel}=action;
   return {mode,positionHead,slot,head,actor,position,travel};
 });
 const compared=[new Set(),new Set()];
 function inspect(){
   const snapshot=structuredClone(latest());
   fields(snapshot,['current','mode','positionHead','viewRevision','candidate']);
   const {current:h,positionHead,viewRevision,candidate,mode}=snapshot;
   fields(h,['slot','head','actor','position','stamp','order','cursor','action','checkpoint','previous']);
   check(mode==='read'&&h.slot.board===null&&h.slot.draft===''&&integer(viewRevision,0,Number.MAX_SAFE_INTEGER));
   check(integer(h.order,0,1)&&integer(h.cursor,0,40)&&!compared[h.order].has(h.cursor));
   check(h.actor===h.slot.play.actor&&h.actor===h.position.actor);
   check(h.head===tag(h.slot)&&positionHead===tag(h.position));
   check(h.stamp===tag([h.head,h.position,h.order,h.cursor,h.checkpoint]));
   plain(h.action);fields(h.action,['route','mode'],['seat']);
   plain(candidate);fields(candidate,['play','position','receipt','previous','expected']);
   fields(candidate.expected,['key','cursor']);
   check(candidate.expected.cursor===h.cursor+1);
   check([candidate.play,candidate.position,candidate.receipt,candidate.previous,candidate.expected.key].every(hash));
   return snapshot;
 }
 function discard(){
   active=null;snapshot=null;epoch++;
   panel.close();
 }
 async function capture(){
   discard();
   const seq=epoch;
   try{
     const first=inspect();
     check(seq===epoch);
     snapshot=first;
     const seal=tag(first),ticket=dm.preview();
     check(empty(ticket));
     const view=await panel.capture(first.current.order===0?320:390);
     if(seq!==epoch)return blank();
     const live=inspect();
     if(seq!==epoch)return blank();
     check(!!view.frame&&!view.paused&&empty(view)&&view.ticket&&tag(live)===seal);
     snapshot=null;
     active={seal,ticket,token:view.ticket};
     return view;
   }catch{
     if(seq===epoch)discard();
     return blank();
   }
 }
 function activate(token,ordinal){
   const captured=active,seq=epoch;
   try{
     check(captured&&typeof token==='string'&&captured.token===token);
     // Consume the selection before the owner lookup. Failure, rotation or
     // cancellation during the lookup must leave no stale actionable ticket.
     active=null;
     const now=inspect();
     check(seq===epoch&&tag(now)===captured.seal);
     snapshot=now;
     const picked=panel.recheck(token,ordinal);
     const {current:h,candidate}=now;
     check(empty(picked)&&picked.positionHead===now.positionHead&&picked.receipt===candidate.receipt);
     check(picked.index===captured.ticket.index&&picked.mode===captured.ticket.mode);
     const option=P.options(h.slot.area,h.slot.play)[picked.index];
     check(option.verb==='go'&&option.id===h.action.route);
     const result=dm.recheck(captured.ticket);
     check(empty(result)&&result.play===candidate.play&&result.position===candidate.position);
     check(result.previous===candidate.previous&&tag(result.expected)===tag(candidate.expected));
     check(result.expected.cursor===h.cursor+1&&seq===epoch);
     // Local duplicate suppression only. A newly opened editor must still
     // consult its own authenticated checkpoint before publication.
     compared[h.order].add(h.cursor);
     return result;
   }catch{throw unavailable()}
   finally{if(seq===epoch&&captured&&captured.token===token)discard()}
 }
 return Object.freeze({capture,activate,discard,revision});
}
function open(role,latest){
 try{return bind(role,latest)}catch{throw unavailable()}
}
module.exports={open};
