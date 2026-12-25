// Desktop-only consistency check for the sealed review. An authenticated
// reader head is a host input. Geometry supplies no observations or commands.
'use strict';
const {review}=require('./dm-discovery.cjs');
const {Area:A,AreaPlay:P}=require('./game-runtime.cjs');
const {check,digest,fields,plain}=require('./rules-expansion/record.cjs');
const pin='f712b8060cfaef1a6ef5b5443b929d5180b603a397cd0d0c175d6a53f7d69859';
const tag=x=>digest(A.canonical(x));

function bind(role,staged,graphBytes,refBytes,geometryBytes,latest){
 check(role==='editor'&&typeof latest==='function'&&typeof geometryBytes==='string'&&digest(geometryBytes)===pin);
 // Use just the already-pinned identities and paired receipts. Coordinates
 // stay inside the editor, even for previously completed crossings.
 const geo=JSON.parse(geometryBytes);
 let source;
 const reader=review(role,staged,graphBytes,refBytes,()=>source);
 const refs=JSON.parse(refBytes);
 check(geo.format==='intro-geometry.1'&&geo.authority==='authoring-only'&&!geo.permissions.length);
 check(geo.revision===refs.revision&&geo.scene===refs.scene&&geo.source===digest(refBytes));
 check(tag(geo.limits)===tag(refs.limits)&&Object.values(geo.limits).every(x=>x===false||x===null));
 const controls=new Map(),pair=(place,id)=>JSON.stringify([place,id]);
 for(const [key,c] of Object.entries(refs.controls)){
   const evidence=geo.controls[key],back=refs.controls[c.reverse];
   check(back.reverse===key&&back.origin===c.destination&&back.destination===c.origin&&back.control===c.control);
   check(evidence.status===c.status&&evidence.reference===digest(A.canonical(c)+'\n')&&evidence.reverse===c.reverse);
   check(!evidence.permissions.length&&evidence.feet===null&&evidence.samples.length>0);
   const endpoints=evidence.reviewAnchors;
   if(c.status==='staged'){
     check(endpoints.length===2&&tag(endpoints)===tag(geo.controls[c.reverse].reviewAnchors.slice().reverse()));
   }else check(endpoints===null&&['reader-only','discovery-required'].includes(c.status));
   const id=pair(c.origin,c.control);
   check(!controls.has(id));controls.set(id,{key,status:c.status});
 }
 check(controls.size===32&&Object.keys(geo.controls).length===controls.size);
 function obtain(){
   // Exactly one head read per operation. Never retain a play after it.
   source=latest();
   try{
     const packet=reader.capture(),{slot,actor}=source;
     check(packet.chart===null&&!packet.permissions.length);
     // A stopped board and its subsequent reader can share a slot digest.
     // The trusted host must bind that panel too. Even at a quiet entrance
     // the board is not a place to offer a reader-only movement index.
     const mode=source.mode===undefined&&!slot.board?'read':source.mode;
     check(mode==='read'||(mode==='board'&&!!slot.board));
     const scope=tag([pin,packet.scope,mode]);
     if(mode==='board')return {packet,view:{scope,paused:true,movements:[],chart:null,permissions:[]}};
     const s=slot.play,here=s.at[actor],options=P.options(slot.area,s);
     const movements=packet.movements.map(m=>{
       const option=options[m.index];check(option.verb==='go');
       const edge=controls.get(pair(here,option.id));
       check(edge&&m.mode===(edge.status==='reader-only'?'review-named':'review-approach'));
       // A paired return is not permission to reveal an approach.
       return {index:m.index,mode:m.mode,paired:m.paired,receipt:tag([pin,packet.scope,edge.key,m.receipt])};
     });
     check(!packet.paused||!movements.length);
     return {packet,view:{scope,paused:packet.paused,movements,chart:null,permissions:[]}};
   }finally{source=null}
 }
 function capture(){return obtain().view}
 function recheck(view,choice){
   plain(view);plain(choice);fields(choice,['index','mode','paired','receipt']);
   const fresh=obtain();
   check(!fresh.view.paused&&tag(view)===tag(fresh.view));
   const i=fresh.view.movements.findIndex(x=>tag(x)===tag(choice));
   check(i>=0);
   // The verified index and review mode may be submitted for a separate
   // authorization. No position, destination, route ID or writer is returned.
   const movement=fresh.packet.movements[i];
   return {index:movement.index,mode:movement.mode,scope:fresh.packet.scope,chart:null,permissions:[]};
 }
 return Object.freeze({capture,recheck});
}
module.exports={bind};
