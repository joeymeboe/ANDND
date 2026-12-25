// Review a two-person approach, crossing, reversal and return to BOTH original
// positions. Never grant access, price the crossing or alter a survey or save.
'use strict';
const assert=require('node:assert/strict');
const {same,compile}=require('./room-survey.cjs');
const {staging,aperture}=require('./room-seating.cjs');
const peer=a=>a==='hero'?'ally':'hero';
const equal=(a,b)=>same(a.hero,b.hero)&&same(a.ally,b.ally);

// Search labelled pairs. Only one traveler moves per step. An occupied square
// cannot be skipped over and two people cannot exchange places in one move.
function search(scene,positions,actor,stationary,accept){
 const queue=[{p:positions,parent:null}],key=p=>p.hero.join(',')+'|'+p.ally.join(',');
 const seen=new Set([key(positions)]);
 for(const state of queue){
   if(accept(state.p)){
     const path=[];
     for(let node=state;node;node=node.parent)path.push(node.p);
     return path.reverse();
   }
   for(const who of stationary?[actor]:[actor,peer(actor)]){
     for(const q of scene.neighbors(state.p[who])){
       if(same(q,state.p[peer(who)]))continue;
       const p={...state.p,[who]:q},k=key(p);
       if(seen.has(k))continue;
       assert(seen.size<65536,'Review size exceeded');
       seen.add(k);queue.push({p,parent:state});
     }
   }
 }
 return null;
}

// 'wait' keeps the other traveler at the initial position. 'threshold' tests
// an explicit wait just before crossing, followed by an explicit reunion.
// No unsuccessful mode falls back to another one.
function propose(scene,start,route,forward,reverse,mode,policy='default'){
 const {actor,revision,positions}=start,partner=peer(actor);
 assert(['pair','wait','threshold'].includes(mode));
 assert(policy==='default'||policy==='restore-seat'&&mode==='pair','Unknown pair policy');
 assert(['hero','ally'].includes(actor)&&Number.isSafeInteger(revision)&&revision>=0);
 const m=staging(scene),origin=scene.get(positions[actor]);
 assert(origin?.place&&!origin.solid&&m.adjacent(positions[actor]).some(p=>same(p,positions[partner])),
   'Need distinct adjacent origin seats');
 const side=scene.available(origin.place,forward).find(x=>x.route===route);
 if(!side||!scene.available(side.to,reverse).some(x=>x.route===route))return {hold:'permission'};
 if(['landing','exterior'].includes(side.kind))return {hold:'geometry'};
 const paired=mode==='pair',stationary=mode==='wait';
 if(paired&&!m.adjacent(side.landing).length)return {hold:'capacity'};
 const near=m.adjacent(side.at);
 const out=search(scene,positions,actor,stationary,p=>same(p[actor],side.at)&&
   (stationary||near.some(q=>same(p[partner],q))));
 if(!out)return {hold:'approach'};
 const command={revision:revision+out.length-1,actor,positions:out.at(-1),grouped:paired};
 const move=(s,allow)=>m.settle(s,m.prepare(s,route,allow),allow);
 const across=move(command,forward);
 let back;
 if(policy==='restore-seat'){
   // Plan the inverse directly into the original pair of approach seats.
   // The unmodified planner still checks the reverse endpoint and the
   // permission of that direction. Never move an already-settled actor.
   const ref=m.prepare(across,route,reverse),seats=command.positions;
   assert(ref.kind===side.kind&&ref.from===side.to&&ref.to===side.place);
   assert(same(ref.after.positions[actor],seats[actor]));
   assert(m.adjacent(seats[actor]).some(p=>same(p,seats[partner])));
   back={...ref.after,positions:structuredClone(seats)};
   const retrace=m.prepare(back,route,forward);
   assert.equal(retrace.to,side.to);
   assert(equal(retrace.after.positions,across.positions));
 }else back=move(across,reverse);
 assert(same(back.positions[actor],side.at));
 if(!paired)assert(same(across.positions[partner],command.positions[partner])&&
   same(back.positions[partner],command.positions[partner]));
 const home=policy==='restore-seat'?out.slice().reverse():
   search(scene,back.positions,actor,stationary,p=>equal(p,positions));
 if(!home){
   // A return to the original follower's approach seat would permit the
   // exact reverse walk. This is a review suggestion, never a new landing.
   assert(paired&&near.some(p=>same(p,command.positions[partner])));
   assert(!same(command.positions[partner],back.positions[partner]));
   for(let i=out.length-1;i>0;i--)for(const who of ['hero','ally'])
     assert(same(out[i][who],out[i-1][who])||
       scene.neighbors(out[i][who]).some(p=>same(p,out[i-1][who])));
   return {hold:'return',alternateSeat:true};
 }
 return structuredClone({start,mode,route,out,across,back,home,stepFeet:scene.input.feet*(out.length+home.length-2),
   ...(policy==='restore-seat'?{policy}:{})});
}
function verify(scene,start,plan,forward,reverse,policy='default'){
 assert(!plan.hold);
 const expected=propose(scene,start,plan.route,forward,reverse,plan.mode,policy);
 assert.deepEqual(expected,plan,'Stale or altered review');
 // Independently check each occupied tile on the recorded walks.
 const independentlyStep=(path,initial)=>{
   assert(equal(path[0],initial));
   for(let i=1;i<path.length;i++){
     const a=path[i-1],b=path[i];
     assert(!same(b.hero,b.ally));
     const who=['hero','ally'].filter(k=>!same(a[k],b[k]));
     assert.equal(who.length,1);
     if(plan.mode==='wait')assert.equal(who[0],start.actor);
     const k=who[0];assert(scene.neighbors(a[k]).some(q=>same(q,b[k])));
   }
 };
 independentlyStep(plan.out,start.positions);independentlyStep(plan.home,plan.back.positions);
 assert(equal(plan.home.at(-1),start.positions));
 if(policy==='restore-seat')assert.deepEqual(plan.home,plan.out.slice().reverse());
}

// Separate, explicit geometry question. Would the other traveler be able
// to lead with no swaps of physical positions? The other traveler's own
// control pair is required. Separate orders never combine permissions.
function previewOtherLead(scene,start,route,controls){
 const actor=peer(start.actor),from=scene.get(start.positions[actor])?.place;
 assert(['hero','ally'].includes(start.actor)&&Number.isSafeInteger(start.revision)&&start.revision>=0);
 const f=controls.find(r=>r.position.actor===actor&&r.position.place===from&&r.req.side.route===route);
 const back=f&&controls.find(r=>r.position.actor===actor&&r.idx===f.idx&&r.position.place===f.req.side.to&&
   r.req.side.route===route&&r.req.side.to===from);
 if(!f||!back||!f.choices.includes(route)||!back.choices.includes(route))return {hold:'independent controls'};
 for(const r of [f,back])assert.deepEqual(scene.approach(r.position,route,new Set(r.choices)),r.req);
 const forward=new Set(f.choices),reverse=new Set(back.choices);
 const alt={actor,revision:start.revision+1,positions:structuredClone(start.positions)};
 const path=propose(scene,alt,route,forward,reverse,'pair');
 if(path.hold)return path;
 verify(scene,alt,path,forward,reverse);
 assert.deepEqual(path.out[0],start.positions);
 assert.deepEqual(path.home.at(-1),start.positions);
 return {reviewOnly:true,originalActor:start.actor,path};
}
function audit(scene,ledger,offset){
 const m=staging(scene);
 const counts={rows:0,exterior:0,held:0,singleOrigin:0,pairedRows:0,singleRows:0,
   trials:0,pair:0,noReturn:0,noApproach:0,wait:0,threshold:0,fixedBlocked:0,thresholdOnly:0,
   singleTrials:0,singleWait:0,singleThreshold:0,unresolved:0,
   restoredSeat:0,otherLead:0,alreadyAtOpening:0,remainingPairHolds:0};
 const covered=new Set(),held=new Set();
 for(const {idx,position,choices,req} of ledger){
   const l=req.side,forward=new Set(choices);
   assert.deepEqual(scene.approach(position,l.route,forward,{review:true}),req);
   const inverse=ledger.find(r=>r.idx===idx&&r.position.place===l.to&&r.req.side.route===l.route);
   assert(inverse&&inverse.req.side.to===position.place);
   const reverse=new Set(inverse.choices);
   counts.rows++;
   if(l.kind==='exterior'){counts.exterior++;continue}
   if(l.kind==='landing'){
     assert.throws(()=>scene.approach(position,l.route,forward));
     const mark=aperture(scene,l.route,offset);
     assert(mark.held&&mark.traces.length>0);held.add(l.route);counts.held++;continue;
   }
   const adjacent=m.adjacent(position.at);
   if(!adjacent.length){counts.singleOrigin++;continue}
   const solo=!m.adjacent(l.landing).length;
   if(solo)counts.singleRows++;else counts.pairedRows++;
   let solved=false;
   for(const other of adjacent){
     const start={actor:position.actor,revision:position.revision,
       positions:{[position.actor]:position.at,[peer(position.actor)]:other}};
     const attempt=mode=>{
       const result=propose(scene,start,l.route,forward,reverse,mode);
       if(!result.hold){verify(scene,start,result,forward,reverse);counts[mode]++}
       return result.hold;
     };
     counts.trials++;
     const pair=attempt('pair'),wait=attempt('wait'),threshold=attempt('threshold');
     if(solo){
       assert.equal(pair,'capacity');counts.singleTrials++;
       if(!wait)counts.singleWait++;
       if(!threshold)counts.singleThreshold++;
     }
     if(pair==='approach'){
       counts.noApproach++;
       const alt=previewOtherLead(scene,start,l.route,ledger);
       if(!alt.hold){
         counts.otherLead++;
         if(alt.path.out.length===1)counts.alreadyAtOpening++;
       }else counts.remainingPairHolds++;
     }
     if(pair==='return'){
       counts.noReturn++;
       const alt=propose(scene,start,l.route,forward,reverse,'pair','restore-seat');
       if(!alt.hold){
         verify(scene,start,alt,forward,reverse,'restore-seat');
         counts.restoredSeat++;
       }else counts.remainingPairHolds++;
     }
     if(wait==='approach')counts.fixedBlocked++;
     if(wait&&!threshold)counts.thresholdOnly++;
     if(solo ? !threshold : !pair)solved=true;
   }
   if(solved)covered.add(idx+'|'+l.route);
   else counts.unresolved++;
 }
 for(const r of ledger)if(r.req.side.kind!=='exterior'&&!m.adjacent(r.position.at).length)
   assert(covered.has(r.idx+'|'+r.req.side.route),'Single-seat origin lacks an audited reverse');
 return {...counts,heldPairs:held.size};
}
module.exports={search,propose,verify,previewOtherLead,audit};

if(require.main===module){
 // Use only the existing four authority pins from the local, restricted
 // survey review. Do not evaluate that script or write any restricted file.
 try{
   const fs=require('node:fs'),path=require('node:path');
   const root=path.join(__dirname,'../private/campaigns/production-maps');
   const file=name=>{const p=path.join(root,name);assert(fs.lstatSync(p).isFile());return fs.readFileSync(p)};
   const manifest=file('review-seats.cjs').toString();
   const pins=new Map([...manifest.matchAll(/=read\('([^']+)','([a-f0-9]{64})'\)/g)].map(m=>[m[1],m[2]]));
   const read=name=>{
     const b=file(name);assert.equal(require('node:crypto').createHash('sha256').update(b).digest('hex'),pins.get(name));
     return JSON.parse(b);
   };
   const area=read('intro.andnd'),g=read('survey/geometry.json'),records=read('survey/controls.json');
   assert.equal(g.authority,'private-review-only');assert.equal(records.authority,g.authority);
   const result=audit(compile(g.plan,area),records.ledger,read('landmarks.json').crop.offset);
   console.log('REVIEW',JSON.stringify(result));
   console.log('HOLD Other-lead counts describe geometry using independent review controls. No inferred access, geometry approval, seat policy, new route or crossing price.');
 }catch{
   console.error('Restricted audit could not verify all inputs and paths. Keep transfers on hold.');process.exitCode=1;
 }
}
