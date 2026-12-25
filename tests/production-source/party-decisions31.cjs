'use strict';
const assert=require('node:assert/strict');
const {Area:A,AreaPlay:P,AreaStore:V}=require('../../campaign/game-runtime.cjs');
const {movement}=require('../../campaign/room-decision31.cjs');
const {access,controls}=require('../../private/campaigns/production-maps/access31.cjs');
const {plan}=require('../../private/campaigns/production-maps/order31.cjs');
const {build,exercise,tag}=require('./route-matrix.cjs');
const copy=x=>JSON.parse(JSON.stringify(x));
let phase=0;
const totals={sourceArrivals:0,transfers:0,alongside:0,aside:0,reported:0,items:0,rolls:0,stale:0,missing:0,commands:0};
function route(idx,onLeg=()=>{}){
 const map=access(),a=A.read(JSON.stringify(map.area)),adapter=movement(map);
 const records=controls().filter(c=>c.idx===idx),path=plan(records);
 const actor=idx?'ally':'hero',other=idx?'hero':'ally',play=String(idx+6).repeat(24),seed=[0,19][idx];
 const lead=P.create(a,{play,seed,rng:2});
 const ref=exercise(a,build(),idx,seed,lead).slot.play;
 const outside={place:a.entry,at:null};
 let current={play:lead,position:{revision:0,actor:'hero',party:{hero:outside,ally:outside}}};
 const moves=[],grants=[],pre=[];
 for(const h of ref.history)if(h.action.verb==='go')moves.push(pre.splice(0));else pre.push(h.action);
 assert.deepEqual(pre,[]);assert.equal(moves.length,32);
 function command(action){
   const s=current.play,x=P.request(a,s,action);
   const next=P.step(a,s,x);
   assert.deepEqual(P.step(a,next,x),next);
   current={position:{...current.position,actor:next.actor},play:next};
   V.inspect({area:a,play:next,board:null,draft:''},true);totals.commands++;
   if(action.verb==='take'){
     const recipients=next.history.at(-1).audience;
     assert.equal(recipients.length,next.at.hero===next.at.ally?2:1);totals.items++;
   }
 }
 const select=k=>{if(k!==current.play.actor)command({verb:'switch'})};
 const group=b=>{if(b!==current.play.grouped)command({verb:'group'})};
 const seen=new Set();
 for(const block of path){
   for(const step of block.steps){
     phase++;
     let action;
     if(step.moved){
       select(step.moved);action={mode:'aside',to:step.to};totals.aside++;
     }else{
       if(!seen.has(step.j)){
         seen.add(step.j);
         for(const x of moves[step.j]){
           if(x.verb!=='switch')select(actor);
           command(x);
         }
       }
       action=step.proposal.action;
       select(actor);group(action.mode==='together');
       const need=a.routes.find(r=>r.id===action.route).needs||[];
       if((step.lead===other||action.mode!=='wait')&&!P.options(a,current.play,other).some(o=>o.verb==='go'&&o.id===action.route)){
         assert(need.length>0);select(step.lead);assert.throws(()=>adapter.preview(current,action));totals.missing++;
         select(actor);
         for(const fact of need)if(!current.play.known[other].includes(fact)){
           assert(current.play.known[actor].includes(fact));command({verb:'report',fact});totals.reported++;
         }
       }
       select(step.lead);
     }
     const before=tag(current);
     const proposal=adapter.preview(current,action);
     onLeg(copy(current),copy(proposal));
     const forged=copy(proposal);forged.next.revision++;
     assert.throws(()=>adapter.commit(current,forged));
     assert.equal(tag(current),before);
     const next=adapter.commit(current,proposal);
     assert.deepEqual(adapter.commit(copy(current),copy(proposal)),next);
     assert.throws(()=>adapter.commit(next,proposal));totals.stale++;
     current=next;
     if(!step.moved){
       totals.transfers++;
       const h=current.play.history.at(-1);
       assert.equal(h.action.id,action.route);assert.equal(h.audience.length,action.mode==='together'?2:1);
       if(action.mode==='together')totals.alongside++;
       if(step.lead===actor){
         const r=records[step.j].n;
         assert.deepEqual(current.position.party[actor],{place:r.place,at:r.at});totals.sourceArrivals++;
       }
     }
     grants.push(tag(current));
   }
 }
 assert.equal(current.play.at.hero,a.entry);assert.equal(current.play.at.ally,a.entry);
 assert.deepEqual(current.play.owners,ref.owners);const values=state=>state.rolls.map(({id,...r})=>{
   assert.equal(state.history.find(h=>h.id===id).action.verb,'confirm');return r;
 });
 assert.deepEqual(values(current.play),values(ref));
 totals.rolls+=ref.rolls.length;
 for(const k of [actor,other]){
   select(k);
   const s=current.play,v=P.view(a,s);
   assert.deepEqual(v.journal.map(e=>e.turn),s.history.filter(h=>h.audience.includes(k)).map(h=>h.turn));
   if(k===other)assert.equal(v.facts.length,s.history.filter(h=>h.action.verb==='report').length);
 }
 return tag(grants);
}
module.exports={route};
if(require.main===module)try{
 const routes=[route(0),route(1)];
 assert.equal(totals.sourceArrivals,64);assert.equal(totals.items,8);assert.equal(totals.rolls,2);
 console.log('PASS',JSON.stringify(totals));
 console.log('PASS each movement uses its own reader options, explicit waits, independent grants, denied approaches, witnessed item transfers and both returns.');
 console.log('Sequence digest',tag(routes));
 console.log('Named transfers have no tactical distance. No source encounter or production start granted.');
}catch(e){
 console.error('HALT phase',phase,JSON.stringify(totals),e.stack.split('\n').filter(l=>/31.cjs:\d/.test(l)).map(l=>l.match(/([\w-]+31.cjs:\d+)/)?.[1]));process.exitCode=1
}
