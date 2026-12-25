// Exercise the public story writer and a separate, private faction projection.
// All state belongs to this process. No actual timer, desktop host or account.
'use strict';
const assert=require('node:assert/strict');
const {Area:A,AreaStore:V,AreaPlay:P,Characters:C,Square:S}=require('../campaign/game-runtime.cjs');
const {memory,engage}=require('../campaign/autoplay-linked.cjs');
const {project,objective,answer}=require('../campaign/dm-clock.cjs');
const area=require('../campaign/regional-watch.cjs');
const seed=7,build={...C.defaults('wizard'),name:'Rowan'},map=area.encounter.map;
const disk=memory();let vault=V.open(disk);
const play=P.create(area,{seed,play:'6'.repeat(24),rng:2,partyBuild:build});
vault.commit(V.add(vault.data,{play,area,draft:'',board:null}));
const slot=()=>vault.current;
const head=s=>A.hash(A.canonical(s));
const read=()=>project(slot(),head(slot()));
let checks=0,denials=0;
function deny(fn){assert.throws(fn,/Unverified clock receipt/);denials++}
function at(t,b=0){
  const prior=structuredClone(slot()),h=head(prior);
  const r=read();
  const events=[{id:'send',at:60},{id:'record',at:60},{id:'close',at:120}].filter(x=>x.at<=t);
  assert.deepEqual(r,{seconds:t,combat:b,source:h,internal:{cutoff:Math.min(120,t),sent:+(t>=60),
    received:t>=60,closed:t>=120,events}});
  assert.deepEqual(read(),r);assert.equal(head(slot()),h);
  const restored=V.open(disk);
  assert(!restored.recovered);assert.deepEqual(project(restored.current,h),r);
  const changed=structuredClone(prior);changed.play.elapsed++;
  deny(()=>project(changed,h));deny(()=>project(changed,head(changed)));
  deny(()=>project(prior,'f'.repeat(64)));
  checks++;
}
function act(verb,id){
  const command=P.request(area,slot().play,id?{verb,id}:{verb});
  vault.send(command);
  const h=head(slot());vault.send(command);assert.equal(h,head(slot()));
}
const quest=()=>objective(slot(),head(slot()),slot().play.actor);
function reviewInspection(){
  const {open}=require('../campaign/dm-decisions.cjs');
  const local=V.open(memory());
  local.commit(V.add(local.data,structuredClone(slot())));
  const current=()=>local.current;
  const view=()=>objective(current(),head(current()),'hero');
  const stage=()=>{
    const option=P.options(area,current().play).find(o=>o.id==='north.watch');
    const offer=open({mode:'story',read:current,text:'Inspect the room'});
    const {version,mode,nonce,choices}=offer.packet;
    const index=choices.find(c=>c.label===option.label).index;
    const proposal=offer.review(JSON.stringify({version,mode,nonce,index}));
    local.send(proposal.confirm());
    assert.equal(view(),null);
  };
  stage();local.send(P.request(area,current().play,{verb:'cancel'}));assert.equal(view(),null);
  stage();
  const receipt=P.request(area,current().play,{verb:'confirm'});
  local.send(receipt);local.send(receipt);
  const active=view();
  assert.equal(active.state,'active');
  assert.equal(active.journal.length,1);
  return active;
}
function alternative(){
  const before=slot();
  const storage=memory();
  let local=V.open(storage);
  local.commit(V.add(local.data,structuredClone(before)));
  const send=(verb,id)=>local.send(P.request(area,local.current.play,id?{verb,id}:{verb}));
  const view=()=>objective(local.current,head(local.current),local.current.play.actor);
  send('switch');
  assert.equal(view(),null);
  assert.equal(answer(local.current,head(local.current),'ally','What is my goal?'),null);
  deny(()=>objective(local.current,head(local.current),'hero'));
  send('switch');
  send('go','link.1');send('cancel');assert.equal(view().state,'active');
  send('go','link.1');send('confirm');
  assert.equal(local.current.play.elapsed,60);assert(local.current.play.trip);
  const late=view();
  assert.match(answer(local.current,head(local.current),'hero','What is my objective?'),/deadline has passed/);
  assert.equal(late.state,'failed');assert.deepEqual(late.goals,[]);
  assert.equal(late.journal.length,2);
  local=V.open(storage);assert(!local.recovered);
  assert.deepEqual(view(),late);
  send('resume','link.1');
  local=V.open(storage);assert(!local.recovered);
  assert.deepEqual(view(),late);
  assert.equal(slot(),before);
}
function run(){
  at(0);assert.equal(quest(),null);
  act('group');
  const query=text=>answer(slot(),head(slot()),slot().play.actor,text);
  const stale=head(slot());
  const reviewed=reviewInspection();
  act('inspect','north.watch');
  assert.deepEqual(quest(),reviewed);
  assert.match(query('How much time do I have?'),/60 seconds left/);
  assert.match(query('What should I do next?'),/Visible choices/);
  assert.equal(query('I take the ticket'),null);
  deny(()=>answer(slot(),stale,'hero','What is my quest?'));
  assert.equal(quest().state,'active');assert.equal(quest().goals.length,1);
  alternative();
  act('take','north.ticket');
  act('go','north.climb');act('go','link.2');at(0);assert.match(query('What is next?'),/pending/);act('cancel');at(0);
  act('go','link.2');act('confirm');act('go','south.path');at(45);assert.match(query('When is the bell?'),/15 seconds left/);
  vault.commit(V.update(vault.data,{...slot(),board:S.create(map,seed,build.cls,build)},'board'));
  const r={get board(){return slot().board},get slot(){return slot()},
    send(c){
      const after=S.step(map,this.board,{...c,revision:this.board.revision});
      vault.commit(V.update(vault.data,V.advanceBoard(slot(),after),'board'));
    }};
  const travel=id=>{r.send({kind:'passage',id});if(r.board.walk)r.send({kind:'finish'})};
  assert.equal(engage(r),'victory');
  travel('enter');r.send({kind:'take'});if(r.board.walk)r.send({kind:'finish'});
  travel('ascend');assert.equal(engage(r),'victory');
  travel('descend');travel('leave');
  vault.commit({...vault.data,mode:'read'});at(57,12);
  const success=quest();
  assert.equal(success.state,'completed');assert.deepEqual(success.goals,[]);
  assert.equal(success.journal.length,2);
  assert.equal(slot().play.history.filter(e=>e.action.verb==='battleTime').length,2);
  act('camp','short');act('cancel');at(57,12);
  act('camp','long');at(57,12);act('confirm');at(60,12);
  assert.equal(slot().play.trip.left,28797);
  const breakPoint=structuredClone(slot()),expected=read(),now=Date.now;
  try{Date.now=()=>now()+31*86400000;assert.deepEqual(read(),expected)}finally{Date.now=now}
  act('breakCamp','long');at(60,12);
  assert.equal(slot().play.lastLong,undefined);
  act('camp','short');act('confirm');at(3660,12);
  const short=read();assert.deepEqual(quest(),success);
  deny(()=>project(slot(),head(breakPoint)));
  const copy=memory();vault=V.open(copy);vault.commit(V.add(vault.data,breakPoint));
  assert.deepEqual(read(),expected);
  act('resumeCamp','long');
  assert.equal(slot().play.lastLong,28857);
  const rested=read();
  assert.equal(rested.seconds,28857);assert.deepEqual(rested.internal,short.internal);
  act('go','link.1');act('confirm');
  assert.equal(read().seconds,28977);assert.deepEqual(read().internal,short.internal);
  const cold=V.open(copy);
  assert(!cold.recovered);
  assert.deepEqual(project(cold.current,head(slot())),read());
  assert.deepEqual(objective(cold.current,head(slot()),'hero'),success);
  for(const mutate of [b=>b.play.battleSeconds++,b=>b.play.lastLong++,b=>b.play.scheduled.shift(),
    b=>b.play.history.find(h=>h.action.verb==='battleTime').action.revision++,
    b=>b.board.history.pop(),b=>b.play.history.at(-1).region.at++,b=>b.area.title='Changed']){
    const b=structuredClone(slot());mutate(b);
    deny(()=>project(b,head(b)));
  }
  assert.deepEqual(quest(),success);
  assert.match(query('What is my quest?'),/secured the gate before the bell/);
  assert(!/courier|keeper|shift|office/i.test(JSON.stringify(success)));
  console.log('PASS current time remaining, visible choices, pending review, companion isolation, both outcomes, stale answer refused.');
  console.log('PASS direct and DM-reviewed inspection agree. Proposal and cancellation did not open a quest. Retried confirmation credited once.');
  console.log('PASS two journey outcomes after cold restart, one quest owner, no deadline reversal after rest or return, no private shift records.');
  console.log('PASS',checks,'replayed clock checkpoints,',denials,'refusals. No advancement on a preview, cancellation, retry or 31 days away.');
  console.log('PASS 45 travel seconds, two 6-second rounds, interruption at 60. One private report and receipt in order. Neither traveler informed.');
  console.log('PASS broken camp and short rest vs resumed long rest. One shift at 120, 28977 seconds on return. No independent world writes.');
}
run();
