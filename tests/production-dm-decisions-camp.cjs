// Public v4 journey in an isolated alternating-slot store. No HTML or device.
'use strict';
const assert=require('node:assert/strict');
const {Area:A,AreaPlay:P,AreaStore:V,Square:S,Characters:C,DMLink:L}=require('../campaign/game-runtime.cjs');
const {memory,engage}=require('../campaign/autoplay-linked.cjs');
const {open,registry}=require('../campaign/dm-decisions.cjs');
const area=require('../campaign/regional-watch.cjs'),map=area.encounter.map;
const clone=structuredClone;
let refusals=0,reopens=0;
function deny(fn,reason=/unavailable/){assert.throws(fn,reason);refusals++}
function store(slot){
  const disk=memory();let vault=V.open(disk);
  vault.commit(V.add(vault.data,clone(slot)));
  return {
    get slot(){return vault.current},
    get board(){return this.slot.board},
    get play(){return this.slot.play},
    get generation(){return vault.revision},
    command(cmd){return vault.send(cmd)},
    act(verb,id){return this.command(P.request(area,this.play,id?{verb,id}:{verb}))},
    enter(){
      const build=this.play.partyBuild,board=S.create(map,this.play.seed,build?.cls||'wizard',build);
      vault.commit(V.update(vault.data,{...this.slot,board},'board'));
    },
    send(command){
      const next=S.step(map,this.board,{...command,revision:this.board.revision});
      vault.commit(V.update(vault.data,V.advanceBoard(this.slot,next),'board'));
    },
    leave(){vault.commit({...vault.data,mode:'read'})},
    cold(){
      const before=vault.data,records=[disk.read(0),disk.read(1)].filter(Boolean).map(t=>JSON.parse(t));
      const latest=records.sort((a,b)=>b.generation-a.generation)[0];
      assert.equal(latest.payload.version,4);
      vault=V.open(disk);
      assert(!vault.recovered);
      assert.deepEqual(vault.data,before);
      V.inspect(this.slot,true);
      reopens++;
    }
  };
}
const ask=(r,text,mode='story')=>open({mode,read:()=>r.slot,text});
const reply=({packet:{nonce,mode,version}},extra={})=>JSON.stringify({nonce,mode,version,index:0,...extra});
function preview(r,id,line=id+' rest'){
  const original=A.canonical(r.slot),ch=ask(r,line);
  const option=P.options(area,r.play).find(o=>o.verb==='camp'&&o.id===id);
  assert(option);
  assert.deepEqual(ch.packet.choices,[{index:0,label:option.label}]);
  const review=ch.review(reply(ch)),direct=P.request(area,r.play,{verb:'camp',id});
  const pending=P.step(area,r.play,direct,r.board).pending;
  assert.equal(review.preview.actor,r.play.actor);
  assert.equal(review.preview.cost,pending.label);
  assert.match(review.preview.cost,/Ends concentration/);
  assert.match(review.preview.cost,id==='long'?/8 hours.*daily resources/:/1 hour.*No Hit Dice spent/);
  assert.equal(A.canonical(r.slot),original);
  return {ch,review,direct,pending};
}
function noProactive(r){
  for(const input of ['Inspect the crossing','Inspect the camp']){
    const packet=ask(r,input).packet;
    assert(!packet.choices.some(c=>/rest/i.test(c.label)));
  }
  for(const input of ['Rest','Camp','Continue resting','Take a long rest and move',
                     'Could I take a short rest?','Long rest · 1 hour','Do not rest','Long rest for free'])
    deny(()=>ask(r,input));
}
function fixture(builtIn=false){
  const partyBuild=builtIn?undefined:{...C.defaults('wizard'),name:'Rowan'};
  const play=P.create(area,{partyBuild,play:'25'.repeat(12),seed:7,rng:2});
  const r=store({area,play,board:null,draft:''});
  deny(()=>ask(r,'Long rest'));
  r.act('group');r.act('inspect','north.watch');r.act('take','north.ticket');
  r.act('go','north.climb');r.act('go','link.2');r.act('confirm');r.act('go','south.path');
  deny(()=>ask(r,'short rest'));
  r.enter();
  const cross=id=>{r.send({kind:'passage',id});if(r.board.walk)r.send({kind:'finish'})};
  assert.equal(engage(r),'victory');
  cross('enter');
  deny(()=>ask(r,'short rest'));
  r.send({kind:'take'});if(r.board.walk)r.send({kind:'finish'});
  cross('ascend');
  assert.equal(engage(r),'victory');cross('descend');cross('leave');
  r.leave();r.cold();
  assert(r.play.cleared);
  assert.equal(r.play.elapsed,57);
  assert.equal(r.play.battleSeconds,12);
  assert.equal(r.play.history.filter(h=>h.action.verb==='victory').length,1);
  assert.equal(r.board.encounters,2);
  return r.slot;
}
function cancelAndInvalidate(slot){
  const r=store(slot);noProactive(r);
  const {ch,review,direct}=preview(r,'short','Short rest · 1 hour');
  for(const forced of [{index:1},{verb:'confirm'},{camp:'long'},{duration:1},{seconds:0},{command:direct}])
    deny(()=>ch.review(reply(ch,forced)));
  review.cancel();deny(()=>review.confirm());
  assert.deepEqual(r.slot,slot);
  const prior=preview(r,'long');
  r.act('switch');
  deny(()=>prior.review.confirm());deny(()=>prior.ch.review(reply(prior.ch)));
  const other=preview(r,'short');
  assert.equal(other.review.preview.actor,'ally');
  const handoff=preview(r,'long');
  r.command(P.request(area,r.play,{verb:'handoff',writer:'chat'}));
  deny(()=>handoff.review.confirm());deny(()=>ask(r,'Long rest'));
  r.command(P.request(area,r.play,{verb:'handoff',writer:'app'}));
  deny(()=>other.review.confirm());
  const current=preview(r,'short');
  r.command(current.review.confirm());
  deny(()=>ask(r,'Long rest'));
  r.act('cancel');r.cold();
  assert.deepEqual(r.board,slot.board);
  assert.equal(r.play.elapsed,slot.play.elapsed);
  assert.equal(r.play.random,slot.play.random);
  deny(()=>L.task(r.slot,'Long rest',[area.digest]),/Invalid area/);
}
function execute(slot,id,stop=false){
  const r=store(slot),control=store(slot);
  const {review,direct,pending}=preview(r,id,id==='short'?'  TAKE a short rest! ':'Long rest · 8 hours');
  const cmd=review.confirm();
  assert.deepEqual(cmd,direct);
  deny(()=>review.confirm());
  assert.deepEqual(r.slot,slot);
  const mark=r.command(cmd);
  control.act('camp',id);
  assert.deepEqual(r.slot,control.slot);
  assert.deepEqual(r.play.pending,pending);
  assert.deepEqual(r.board,slot.board);
  assert.equal(r.play.elapsed,57);
  r.cold();
  const before=r.generation;
  assert.deepEqual(r.command(cmd),mark);
  assert.equal(r.generation,before);
  const consent=P.request(area,r.play,{verb:'confirm'});
  const crossing=r.command(consent);
  control.act('confirm');
  assert.deepEqual(r.slot,control.slot);
  assert.equal(r.play.elapsed,60);
  assert.equal(r.play.trip.left,(id==='long'?28800:3600)-3);
  assert.deepEqual(r.board.actors,slot.board.actors);
  assert.deepEqual(r.play.scheduled.map(e=>e.id),['bell','merchant']);
  r.cold();
  for(const line of ['long rest','Continue resting','Stop resting','Inspect the crossing'])
    deny(()=>ask(r,line));
  deny(()=>ask(r,'Move up','board'));
  const again=r.generation;
  assert.deepEqual(r.command(consent),crossing);
  assert.equal(r.generation,again);
  const verb=stop?'breakCamp':'resumeCamp';
  const done=P.request(area,r.play,{verb,id});
  const receipt=r.command(done);
  control.act(verb,id);
  r.cold();assert.deepEqual(r.slot,control.slot);
  const last=r.generation;
  assert.deepEqual(r.command(done),receipt);assert.equal(r.generation,last);
  assert(!r.play.trip);
  assert.equal(r.play.elapsed,stop?60:id==='short'?3657:28857);
  assert.equal(r.board.history.filter(h=>h.kind==='camp').length,stop?0:1);
  for(const who of r.board.members){
    const a=slot.board.actors[who];
    assert.deepEqual(r.board.actors[who],stop?a:id==='long'?C.longRest(a):C.shortRest(a));
  }
  if(id==='long'&&!stop){
    assert.equal(r.play.lastLong,28857);
    deny(()=>ask(r,'Long rest'));
    preview(r,'short').review.cancel();
    for(const mutate of [x=>x.play.lastLong--,x=>x.board.lastLong++,x=>x.play.history.at(-1).region.at++,
                          x=>x.play.battleSeconds++,x=>x.play.elapsed--,x=>x.board.history.at(-1).duration='short']){
      const copy=clone(r.slot);mutate(copy);
      deny(()=>ask({slot:copy},'Short rest'));
    }
  }
  assert.equal(r.play.random,slot.play.random);
  return r.slot;
}
assert.deepEqual(registry.explicitStory,['camp']);
for(const verb of ['breakCamp','resumeCamp','battleTime'])assert(registry.localOnly.includes(verb));
const slot=fixture(),before=A.canonical(slot);
cancelAndInvalidate(slot);
execute(slot,'short');
execute(slot,'long');
execute(slot,'long',true);
assert.equal(A.canonical(slot),before);
const basic=fixture(true);
const local=P.options(area,basic.play);
assert.deepEqual(local.filter(o=>o.verb==='camp').map(o=>o.id),['short','long']);
const {request}=L.task(basic,'Inspect the crossing',[area.digest]);
assert.deepEqual(request.choices.map(o=>o.label),local.filter(o=>o.verb==='go').map(o=>o.label));
console.log('PASS built-in local packet contained only the visible routes. Both rest options were withheld. No dispatch.');
console.log('PASS public v4 controller, two battles and one completion before rest. Foreground short and long requests expose one matching option each. No rest in an ordinary review.');
console.log('PASS direct and reviewed commands, complete costs, player confirmation, cancellation, interruption after 3 seconds, stop without recovery, both completed rests, cooldown and duplicate receipts.');
console.log('PASS',reopens,'cold v4 reopens and',refusals,'refusals including changed owner, transferred writer, busy board, stale, compound and forged choices and edited time receipts.');
