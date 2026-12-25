'use strict';
const {site,commit,assert,cold,point}=require('./dm-spell-ceremony.cjs');
const {admit,event}=require('./dm-spell-called.cjs');
const H=require('../campaign/spell-levels/2/flock-of-familiars.cjs');
const {flock}=require('../campaign/dm-spell-witness.cjs');
const K=require('../campaign/spell-rulings/knowledge.cjs');
const f=site(H,'ally',2),{s,a,actor}=f;
s.familiarOwners={[actor]:'prior'};s.summonSheets={};s.units[actor].languages=['common'];
Object.assign(a,{templatesApproved:true,clearance:true,touch:true,contactFree:true,familiarReview:true,
  existing:'prior',roster:[],subjects:[],spirit:'fey'});
for(const [i,k] of ['owl','frog'].entries()){
  const at=i?{q:0,r:1,z:0}:point(1);
  if(i)s.places.room.cells.push(at);
  admit(f,k,{species:k,type:'beast'});
  Object.assign(a.roster[i],{at,clear:true});
}
const start=commit(f),g=start.calls[0],member='owl',place='room',packet='witness-a';
const seen=cold(H.contact(start,event(start,g,{member,packet,kind:'senses',channel:'both',witnessApproved:true})));
const e=event(seen,g,{member,place,packet,kind:'witness'});
const sight={actor,origin:member,place,packet,revision:e.revision,stamp:e.stamp,live:true,permitted:true,
  sensed:true,pathReviewed:true,channel:'sight',kind:'observation',subject:'guardian',at:point(10),
  feet:45,visible:true,words:'Blue.'};
const sound={...sight,kind:'heard',channel:'sound',medium:'speech',speaker:'guardian',
  language:'common',audible:true,words:'Wait.'};
const lookup=()=>({...e,contactLive:true,approved:true,at:point(1),facts:[sight,sound,
  {...sight,omitFromMemory:true,words:'Omitted.'},{...sound,language:'abyssal',words:'Unknown.'},
  {...sight,owner:'missing',words:'Absent.'},{...sight,actor:'hero',words:'Other.'}]});
const out=flock(seen,e,lookup);
assert.deepEqual(K.view(out,actor).memories,['Blue.','Wait.']);
assert.deepEqual(K.view(out,'hero').memories,[]);
assert.deepEqual(K.view(seen,actor).memories,[]);
assert.deepEqual(cold(out),cold(flock(cold(seen),cold(e),lookup)));
assert.throws(()=>flock(out,e,lookup));
assert.throws(()=>flock(seen,{...e,member:'frog'},lookup));
const denied=cold(seen);denied.units[member].canHear=false;
assert.deepEqual(K.view(flock(denied,e,lookup),actor).memories,['Blue.']);
denied.shunted={guardian:{omitFromMemory:true}};
assert.deepEqual(K.view(flock(denied,e,lookup),actor).memories,[]);
assert.throws(()=>flock(seen,e,()=>({...lookup(),stamp:'changed'})));
console.log(JSON.stringify({actor,chosen:2,other:0,withDeafness:1,withAbsentSubject:0,staleRefused:true,restored:true}));
