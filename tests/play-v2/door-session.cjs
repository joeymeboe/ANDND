'use strict';
// All commands come from the live registered reader. Only these tests see
// source addresses. The offline phone and all of its writes stay in memory.
const assert=require('node:assert/strict');
const load=name=>require('../../campaign/'+name+'.cjs');
const {session,play,source}=require('./session.cjs');
const geometry=load('room-geometry43'),crossings=load('dm-house-crossings43');
const survey=crossings.floorPlan(geometry.load(geometry.full));
const rooms=source.rules.rooms;
const same=(a,b)=>String(a)===String(b);
const slots=['hero','ally'];

function entry(seed=3){
 const f=session(seed);
 f.choose(a=>a.op==='follow');
 for(const name of ['Portico','Foyer','Main hall','Upper hall'])f.go(name);
 return f;
}
function battle(f){
 f.go('Third-floor landing');
 for(let i=0;i<80&&f.state.fight;i++){
   const actions=f.offers();
   const a=actions.find(a=>/^Soul Harvest.*2 psi/.test(a.label))||
     actions.find(a=>/^Attack · (?!Unarmed)/.test(a.label))||
     actions.find(a=>/^Attack|^Acid Splash|^End Turn/.test(a.label));
   assert(a,'No available encounter setup choice');
   f.choose(b=>a.id===b.id);
 }
 assert(!f.state.fight);
}

function passage(from,to){
 const matches=Object.values(survey.endpoints).filter(e=>rooms[e.origin].name===from&&rooms[e.destination].name===to);
 assert.equal(matches.length,1,'Expected one surveyed doorway');
 return matches[0];
}
const home='Upper hall',away='Library';
const route=passage(home,away),back=survey.endpoints[route.reverse];
const lock=Object.values(survey.endpoints).find(e=>source.rules.gates[e.route].mode==='lock'&&
  e.origin===source.rules.gates[e.route].fromSide);
const step=(f,to)=>f.choose(a=>a.op==='step'&&same(a.target,to));
function locked(f){
 battle(f);
 for(const mode of ['search','show','open'])f.choose(a=>a.op==='gate'&&a.mode===mode);
 f.go('Foot of the stairs');
 f.go(rooms[lock.origin].name);
 const from=f.state.members.hero.position;
 const cells=survey.places[lock.origin].cells;
 const paths=new Map([[String(from),[]]]),queue=[from];
 for(const p of queue){
   if(same(p,lock.at))break;
   for(const n of cells.find(c=>same(c.at,p)).neighbors)if(!paths.has(String(n))){
     paths.set(String(n),[...paths.get(String(p)),n]);queue.push(n);
   }
 }
 for(const n of paths.get(String(lock.at)))step(f,n);
 return f;
}
function hall(f){
 f.go(away);f.go(home);
 assert(same(f.state.members.hero.position,route.at));
 return f;
}
// Convert a difference between two registered survey cells to screen-world
// squares. This uses no client route or choice metadata to predict arrivals.
function delta(from,to){
 assert.equal(from[0],to[0]);
 return [from[2]-to[2],to[1]-from[1]];
}
const positions=(edge)=>[edge.landing,edge.alternatives[0]];
function arrived(f,edge){
 return slots.every((k,i)=>{
   const m=f.state.members[k];
   return m.place===edge.destination&&same(m.position,positions(edge)[i]);
 });
}
function clone(f,dm=f.dm){return session(3,f.raw,null,dm)}
function verifyResume(f,reader){
 const resumed=clone(f,reader);
 return resumed.read().stamp===f.read().stamp&&resumed.read().cp.digest===f.read().cp.digest&&
   JSON.stringify(resumed.state)===JSON.stringify(f.state);
}
function refuses(world,state,token,occupied=[]){
 try{
   world.advance(state,{token},load('dm-house-events43').canSee,{occupied});
   return false;
 }catch(error){
   if(error.message!=='Invalid fixture or history.')throw error;
   return true;
 }
}
function build(check){
 const root=entry(),base=hall(clone(root)),cold=load('dm-house43').open();
 const world=crossings.bind(source,survey);
 const fixtures={rates:[]};
 const inside=survey.places[route.origin].cells.find(c=>same(c.at,route.at)).neighbors
   .find(p=>same(delta(route.at,p),[-1,0]));
 const start=base.state.members.hero.position;
 const path={
   ordinary:delta(start,inside),home:[0,0],away:delta(start,route.landing),
   farther:delta(start,route.alternatives[0]),
   seats:[route,back].map(e=>positions(e).map(p=>delta(start,p)))
 };
 for(const rate of [1,3]){
   const steps=['Resume at the unlocked threshold with a follower','Walk one square inside',
     'Return to the threshold','Cross once','Cross back once','Reopen with a fresh reader'];
   check('door-roundtrip-'+rate+'x','session',steps,
    {ordinary:true,out:true,back:true,crossings:[0,1,2],decisions:6,restored:true},()=>{
     const f=clone(base);
     if(rate===3)f.fast();
     const {raw}=f,initial=f.state;
     step(f,inside);
     const ordinary=same(f.state.members.hero.position,inside)&&same(f.state.members.ally.position,start);
     const tally=()=>f.state.crossings-initial.crossings,counts=[tally()];
     step(f,start);f.go(away);
     const out=arrived(f,route);
     counts.push(tally());f.go(home);counts.push(tally());
     const observed={ordinary,out,back:arrived(f,back),crossings:counts,decisions:f.state.revision-initial.revision,
       restored:verifyResume(f,cold)};
     fixtures.rates.push({raw,rate,path,stamp:f.read().stamp});
     const {reader,generation,rules}=f.read().cp;
     return {observed,rate,seed:initial.seed,revision:initial.revision,reader,generation,rules};
   });
 }
 check('door-locked','session',['Reach the registered lock without a key','Check offers and request the crossing','Reopen'],
   {atLock:true,offered:false,plan:false,rejected:true,unchanged:true,restored:true},()=>{
     const f=locked(clone(root));
     const token=world.at(lock.origin).find(t=>world.side(t).route===lock.route);
     assert(token,'Missing surveyed lock');
     const attempted=structuredClone(f.state);
     const rejected=refuses(world,attempted,token);
     const observed={atLock:same(f.state.members.hero.position,lock.at)&&!f.state.doors[lock.route]?.open&&
       !f.state.owners.key,offered:f.offers().some(a=>a.op==='go'&&a.destination===lock.destination),
       plan:!!world.plan(f.state,token),rejected,unchanged:JSON.stringify(f.state)===JSON.stringify(attempted),
       restored:verifyResume(f,cold)};
     fixtures.lock={raw:f.raw,target:delta(lock.at,lock.landing)};
     return {observed,revision:f.state.revision,seed:f.state.seed};
   });
 // The roster comes from the atlas, not the runtime offer list. For every
 // measured same-floor free door here, compare against its registered seats.
 const doors=Object.entries(survey.endpoints).filter(([,e])=>e.origin===route.origin&&
    e.status==='measured'&&source.rules.gates[e.route].mode==='free'&&e.at[0]===e.landing[0]);
 assert(doors.length>=2,'Too few registered variations');
 for(const [i,[token,e]] of doors.entries()){
   check('door-route-'+(i+1),'session',['Choose surveyed free doorway '+(i+1),'Confirm','Take its inverse'],
     {out:true,back:true,crossings:2},()=>{
       const f=clone(root),before=f.state.crossings;
       f.choose(a=>a.op==='go'&&a.target===token);
       const out=arrived(f,e);
       f.choose(a=>a.op==='go'&&a.target===e.reverse);
       return {observed:{out,back:arrived(f,survey.endpoints[e.reverse]),crossings:f.state.crossings-before},
         generated:true,eligible:doors.length};
     });
   check('door-obstructed-'+(i+1),'session',['Reserve the primary landing of doorway '+(i+1),
     'Attempt crossing with a free alternative seat'],{available:true,blocked:true,rejected:true,unchanged:true},()=>{
       const s=structuredClone(root.state),occupied=[e.landing];
       const available=!!world.plan(s,token),blocked=!world.plan(s,token,occupied);
       const rejected=refuses(world,s,token,occupied);
       return {observed:{available,blocked,rejected,unchanged:JSON.stringify(s)===JSON.stringify(root.state)},generated:true};
     });
 }
 return fixtures;
}
module.exports={build,play};
