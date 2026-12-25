'use strict';
// An interrupted approach is just the committed prefix. No destination
// or delayed interaction may survive into a new decision.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {fixture}=require('./journey53.cjs'),dir='private/architecture-audit/5.3/code/';
const f=fixture(undefined,fs.readFileSync(dir+'e7.json','utf8')),dm=f.dm;
const Room=require('../../../campaign/room-house43.cjs').open(dm);
const travel=require('../../../game/room-travel.js');
const limits=require('../../../campaign/reply-limits.cjs').zeroTier;
const digest=require('../../../campaign/game-runtime.cjs').DMLink.digest;
const stamp=require('../../../campaign/decision-stamp.cjs');
const at=s=>Object.values(s.play.members).map(m=>[m.place,m.position]);
function select(s,choice){
 const a=dm.scene(s).actions.find(typeof choice==='string'?a=>a.op===choice:choice);
 assert(a);return dm.choose(s,{id:a.id,head:dm.head(s)});
}
const start=f.state,reverse=a=>a.op==='go'&&dm.linkAnchor(a.target)==='e7';
const pending=select(start,reverse);assert(pending.play.pending);
const restored=dm.restore(JSON.parse(JSON.stringify(pending)),dm.head(pending));
assert.deepEqual(restored,pending);assert.deepEqual(at(restored),at(start));
const cancel=select(restored,'cancel');assert(!cancel.play.pending);assert.deepEqual(at(cancel),at(start));
assert.deepEqual(cancel.play.sheets,start.play.sheets);
const done=select(restored,'confirm');assert(!done.play.pending);assert.notDeepEqual(at(done),at(start));
assert.throws(()=>dm.choose(done,{id:dm.scene(restored).actions.find(a=>a.op==='confirm').id,head:dm.head(restored)}));
function render(s){
 const width=390,v=dm.view(s),h=Room.present(s,{width,orbit:true},limits);
 const session={...v,stamp:stamp(digest([s.play.play,s.play.revision,v.head])),revision:s.play.revision,chart:h.chart};
 return {...session,frame:Room.furnished(s,h,session,width,2)};
}
const target=a=>a.op==='go'&&dm.linkAnchor(a.target)==='enter-e2';
let s=cancel;
const first=render(s),id=dm.scene(s).actions.find(target).id;
const key=first.actions.find(a=>a.id===id).passageKey;
for(let n=0;n<3;n++){
 const v=render(s),a=v.actions.find(a=>a.passageKey===key);assert(a&&!a.atSite);
 const approach=v.frame.approaches.find(r=>r.choice===a.id);
 assert(approach.path.length>1);s=select(s,c=>c.id===approach.via);
 assert(!s.play.pending);assert.equal(dm.scene(s).place,'village-1');
}
assert.notDeepEqual(at(s),at(start));const interrupted=dm.restore(JSON.parse(JSON.stringify(s)),dm.head(s));
assert.deepEqual(interrupted,s);assert.throws(()=>select(interrupted,target));
const next=render(interrupted).actions.find(a=>a.passageKey===key);assert(next&&!next.atSite);
fs.writeFileSync(dir+'controls.json',JSON.stringify({pendingRestore:true,cancel:true,staleConfirmRejected:true,reverse:true,interruptedAfter:3,exactResume:true,remoteCrossingRejected:true,stableKey:true}));
