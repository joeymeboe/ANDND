'use strict';
// Generate independent expectations only from the owner's offline review data.
// A failure never prints the assertion contents, hidden route IDs or roll data.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const assert=require('node:assert/strict');
const {Area:A,AreaPlay:P,AreaStore:V}=require('../../campaign/game-runtime.cjs');
const root=path.resolve(__dirname,'../../private/campaigns');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const tag=x=>sha(A.canonical(x));
const source=()=>JSON.parse(read('production-source/intro.json'));
let phase='source';
function build(){
 const d=source(),review=JSON.parse(read('production-source/review.json'));
 const raw=read('stage7/interior/outcome.json'),doc=JSON.parse(raw);
 assert.equal(sha(raw),d.areaHash);assert.equal(d.authority,'offline-review-only');
 assert.deepEqual(d.cases,review.cases);
 const places=new Map(d.places.map(p=>[p.id,p]));
 assert.equal(places.size,16);assert.equal(doc.entry,d.entry);
 for(const p of review.places){
   for(const key of ['roles','people','events','items','objects','encounter','secrets'])
     assert.deepEqual(p[key],places.get(p.id)[key]);
 }
 const all=[];
 for(const r of d.routes){
   const base=doc.routes.find(x=>x.id===r.id);
   assert(base.back&&base.from===r.from&&base.to===r.to);
   assert.deepEqual(base.needs||[],r.needs);
   for(const [from,to] of [[r.from,r.to],[r.to,r.from]]){
     assert(places.has(from)&&places.has(to));
     all.push({id:r.id,from,to,needs:r.needs});
   }
 }
 assert.equal(new Set(all.map(e=>e.from+'>'+e.to)).size,32);
 function plan(reverse){
   const directions=new Set(),steps=[],order=[];
   function walk(at){
     if(!order.includes(at))order.push(at);
     const edges=all.filter(e=>e.from===at);
     if(reverse)edges.reverse();
     for(const e of edges){
       if(directions.has(e.id))continue;
       directions.add(e.id);
       steps.push(e);
       walk(e.to);
       steps.push(all.find(f=>f.id===e.id&&f.from===e.to));
     }
   }
   walk(d.entry);
   assert.equal(order.length,16);assert.equal(steps.length,32);
   assert.equal(steps.at(-1).to,d.entry);
   return {order,steps};
 }
 const plans=[plan(false),plan(true)];
 assert.notDeepEqual(plans[0].order,plans[1].order);
 const blocks=d.cases.map(c=>({id:c.id,at:c.place,requires:c.all,check:c.check,
    deny:c.all.map((_,n)=>({missing:n})),consequence:c.fact}));
 assert.equal(blocks.filter(c=>c.check).length,7);
 const items=d.places.flatMap(p=>p.items.map(id=>({id,at:p.id})));
 assert.equal(items.length,4);
 for(const i of items)assert(doc.items.some(j=>j.at===i.at&&j.id===i.id));
 const stops=d.events.filter(e=>e.on==='finish');
 assert.equal(stops.length,3);assert(stops.every(e=>e.needs.length));
 return {source:d.revision,entry:d.entry,plans,blocks,items,stops,events:d.events,
   visibility:d.places.map(({id,people,roles,secrets,events})=>({id,people,roles,secrets,events})),
   unsupported:d.unsupported,deferred:d.deferred,restrictions:['wrong place','concealed direction','already held',
    'absent speaker','out of turn','stale','missing condition','already attempted','unearned ending']};
}
const step=(a,s,x)=>P.step(a,s,P.request(a,s,x));
function exercise(a,m,idx,seed,opening){
 const actor=idx?'ally':'hero',other=idx?'hero':'ally';
 let s=opening??P.create(a,{play:String(idx+5).repeat(24),seed,rng:2});
 if(opening)assert.deepEqual(s,P.create(a,{play:opening.play,seed,rng:2}));
 if(idx)s=step(a,s,{verb:'switch'});
 const before=structuredClone(s),seen=new Set(),items=new Set(),denials=new Set();
 const deny=(reason,x)=>{
   const head=tag(s);assert.throws(()=>step(a,s,x));assert.equal(tag(s),head);denials.add(reason);
 };
 let turns=0,confirmations=0;
 for(const e of m.plans[idx].steps){
   assert.equal(s.at[actor],e.from);
   const loc=m.visibility.find(p=>p.id===e.from);
   const fresh=!seen.has(e.from);seen.add(e.from);
   if(fresh){
     const hidden=a.routes.find(r=>r.from!==e.from&&r.to!==e.from);
     deny('wrong place',{verb:'go',id:hidden.id});
     const foreign=a.people.find(p=>p.at!==e.from);
     if(foreign)deny('absent speaker',{verb:'talk',id:foreign.id});
     const blocked=m.events.filter(v=>v.at===e.from&&v.needs?.some(f=>!s.known[actor].includes(f)));
     for(const v of blocked)deny(v.on==='finish'?'unearned ending':'missing condition',{verb:v.on,id:v.id});
     for(const npc of loc.people){
       s=step(a,s,{verb:'talk',id:npc});assert.equal(s.history.at(-1).action.id,npc);
     }
     for(const item of m.items.filter(i=>i.at===e.from)){
       const x={verb:'take',id:item.id};
       s=step(a,s,x);assert.equal(s.owners[item.id],actor);items.add(item.id);deny('already held',x);
     }
   }
   const gate=e.needs.find(k=>!s.known[actor].includes(k));
   if(gate){
     deny('concealed direction',{verb:'go',id:e.id});
     assert(!P.scene(a,s).links.some(l=>l.route===e.id||l.id===e.id));
     const check=m.events.find(ev=>ev.fact===gate&&ev.on==='check'&&ev.at===e.from);
     assert(check);
     const x={verb:'check',id:check.id};
     s=step(a,s,x);assert(s.pending);
     const cancel=step(a,s,{verb:'cancel'});assert.deepEqual(cancel.rolls,s.rolls);
     s=step(a,s,{verb:'confirm'});confirmations++;
     deny('already attempted',x);
     if(!s.known[actor].includes(gate))return null;
   }
   const cmd=P.request(a,s,{verb:'go',id:e.id});
   const old=tag(s);
   assert.throws(()=>P.step(a,s,{...cmd,actor:other}));denials.add('out of turn');
   assert.equal(tag(s),old);
   const next=P.step(a,s,cmd);
   assert.equal(next.at[actor],e.to);assert.equal(next.at[other],m.entry);
   assert.equal(next.revision,s.revision+1);
   assert.deepEqual(P.step(a,next,cmd),next);
   assert.throws(()=>P.step(a,next,{...cmd,id:'other'}));denials.add('stale');
   s=next;turns++;
 }
 assert.equal(items.size,4);assert.equal(seen.size,16);assert.equal(s.at[actor],m.entry);
 assert.deepEqual(s.known[other],before.known[other]);
 return {slot:{area:a,play:s,board:null,draft:''},turns,confirmations,denials:denials.size};
}
module.exports={build,exercise,tag};
if(require.main===module)(async()=>{
 process.umask(0o077);
 const m=build(),digest=tag(m);
 // Derive binary controls for every independently reviewed threshold. No roll
 // or check is injected into an actor to cover unsupported reader mechanics.
 for(const c of m.blocks){
   for(const denied of c.deny){
     const satisfied=c.requires.map((_,i)=>i!==denied.missing);
     assert.equal(satisfied.every(Boolean),false);
   }
   if(c.check)assert(Number.isSafeInteger(c.check.dc)&&c.check.dc>0);
 }
 const file=path.join(root,'production-maps','expectations-'+digest+'.json');
 if(!fs.existsSync(file))fs.writeFileSync(file,A.canonical(m),{mode:0o600,flag:'wx'});
 assert.equal(sha(fs.readFileSync(file)),digest);
 console.log('FROZEN independent reference',digest,'16 places, 32 directions, four items, 17 conditions, seven checks, three stops, two distinct visit orders.');
 phase='staging';
 const a=A.read(read('production-maps/intro.andnd'));
 assert.equal(m.entry,a.entry);assert.equal(m.events.length,a.events.length);
 for(const ev of m.events)assert(a.events.some(v=>tag(v)===tag(ev)));
 for(const edge of m.plans[0].steps)assert(a.rooms.find(r=>r.place===edge.from).exits.some(x=>x.route===edge.id));
 for(const idx of [0,1]){
   phase='reader '+idx;
   let result;
   for(let attempt=0;!result&&attempt<64;attempt++)result=exercise(a,m,idx,(attempt*2654435761)>>>0);
   assert(result);
   phase='restore '+idx;
   const {slot,turns,confirmations,denials}=result;
   const b=await V.restore(await V.backup(slot),undefined,[a]);
   function capture(slot){
     const sp=slot.play;
     let prev=P.create(a,{play:sp.play,seed:sp.seed,rng:sp.rng});
     const trace=[];
     for(const h of sp.history){
       const n=P.step(a,prev,P.request(a,prev,h.action,h.id));
       assert.deepEqual(n.history.at(-1),h);
       const delta=Object.keys(n.owners).filter(i=>prev.owners[i]!==n.owners[i]);
       trace.push({revision:n.revision,actor:prev.actor,controls:tag(P.options(a,prev)),action:tag(h.action),
         observed:tag([n.known,h.audience]),cost:n.tick-prev.tick,delta,pending:tag(n.pending),rolls:n.rolls.length});
       prev=n;
     }
     assert.deepEqual(prev,sp);return trace;
   }
   const expected=capture(slot),actual=capture(b);
   const fault=rows=>{
     const i=expected.findIndex((v,i)=>tag(v)!==tag(rows[i]??null));
     return i<0?(rows.length===expected.length?null:expected.length+1):i+1;
   };
   assert.equal(fault(actual),null);
   const dropped=actual.slice();dropped.splice(2,1);assert.equal(fault(dropped),3);
   const doubled=structuredClone(actual),n=doubled.findIndex(r=>r.delta.length);
   assert(n>=0);doubled[n].delta.push(doubled[n].delta[0]);assert.equal(fault(doubled),n+1);
   console.log('TRACE',actual.length,'decisions, exact match after restore. Injected omission and duplicate grant detected at the first affected revisions.',tag(actual));
   assert.deepEqual(b,slot);assert.deepEqual(P.options(a,b.play),P.options(a,slot.play));
   console.log('PASS isolated role',idx+1,turns,'crossings,',confirmations,'confirmed access checks,',denials,'denial types, four items, witnessed state and next choices identical on restore.');
 }
 console.log('LIMIT prepared testing copies with deterministic successful-check fixtures. No live setup or play touched. Not full rules, encounter completion or physical Android proof.');
})().catch(e=>{console.error('STOP',phase,'at',e.stack?.split('\n').find(x=>x.includes('route-matrix.cjs'))?.match(/:\d+:\d+/)?.[0]);process.exitCode=1});
