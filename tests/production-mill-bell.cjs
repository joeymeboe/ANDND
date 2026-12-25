// Validate the actual portable adventure with disposable saves. No service,
// player history or unreviewed pack. The private class is supplied on stdin.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {Area:A,AreaPlay:P,AreaStore:V,Square:S,Characters:C}=require('../campaign/game-runtime.cjs');
const {memory,engage}=require('../campaign/autoplay-linked.cjs');
const area=A.read(fs.readFileSync('examples/The-Mill-Bell.andnd','utf8'));
const map=area.encounter.map,pack=JSON.parse(fs.readFileSync(0,'utf8'));
const draft=C.defaults('pugilist',pack);
assert.deepEqual(area,require('../campaign/mill-bell.cjs'));
assert(P.canBuild(area,draft));
for(const other of [require('../campaign/split-level.cjs'),require('../campaign/regional-watch.cjs')])
  assert(!P.canBuild(other,draft));
assert(!P.canBuild(area,{...draft,custom:{...pack,revision:pack.revision+1}}));
function start(seed,partyBuild=draft){
  const disk=memory();
  let vault=V.open(disk);
  const play=P.create(area,{play:'d'.repeat(24),seed,rng:2,partyBuild});
  vault.commit(V.add(vault.data,{area,play,board:null,draft:''}));
  const run={
    get slot(){return vault.current}, get board(){return vault.current.board},
    act(verb,id){
      const cmd=P.request(area,this.slot.play,id?{verb,id}:{verb});
      vault.send(cmd);
      const before=vault.revision;
      vault.send(cmd);
      assert.equal(vault.revision,before);
    },
    reopen(){
      const before=vault.data;
      vault=V.open(disk);assert(!vault.recovered);assert.deepEqual(vault.data,before);
      V.inspect(vault.current,true);
    },
    begin(){
      const {encounter,together}=P.view(area,this.slot.play);assert(encounter&&together);
      const board=S.create(map,seed,partyBuild.cls,partyBuild);
      vault.commit(V.update(vault.data,{...this.slot,board},'board'));
    },
    leave(){assert(!this.board.battle);vault.commit({...vault.data,mode:'read'})},
    send(command){
      const next=S.step(map,this.board,{...command,revision:this.board.revision});
      vault.commit(V.update(vault.data,V.advanceBoard(this.slot,next),'board'));
    },
    walk(command){this.send(command);if(this.board.walk)this.send({kind:'finish'})},
    toMill(){
      this.act('group');this.act('take','north.ticket');this.act('go','north.climb');
      this.act('go','link.2');this.act('cancel');assert.equal(this.slot.play.owners['north.ticket'],'hero');
      this.act('go','link.2');this.act('confirm');this.act('go','south.path');
      assert.equal(this.slot.play.elapsed,45);assert.equal(this.slot.play.owners['north.ticket'],null);
      this.reopen();
    },
    bridge(){
      this.act('go','link.1');this.act('confirm');
      if(this.slot.play.trip){this.reopen();this.act('resume','link.1')}
    },
    end(id){
      this.act('finish',id);this.reopen();this.act('confirm');this.reopen();
      assert.equal(this.slot.play.ending,id);
    }
  };
  return run;
}
async function verify(){
  const r=start(1410);
  r.toMill();r.begin();r.walk({kind:'engage'});
  const act=(action,args={})=>r.send({kind:'tactic',actorId:'hero',intent:{kind:'act',aim:{action,...args}}});
  const initial=r.board.actors.hero;
  act('dig');act('move',{cell:{q:2,r:3}});
  const fall=r.board.battle.rolls.at(-1);
  assert.equal(fall.kind,'fall');
  assert.equal(r.board.actors.hero.hp,initial.hp-Math.floor(fall.value/2));
  r.reopen();act('withdraw');r.leave();
  assert(r.board.actors.hero.deep>0);
  r.act('camp','long');r.act('confirm');r.reopen();
  assert.equal(r.slot.play.elapsed,60);assert(r.slot.play.trip.left>0);
  const backup=await V.backup(r.slot);
  await assert.rejects(()=>V.restore(backup,undefined,[require('../campaign/regional-watch.cjs')]));
  const restored=await V.restore(backup,undefined,[area]);
  assert.deepEqual(restored,r.slot);
  const second=V.open(memory());second.commit(V.add(second.data,restored));
  const resume=P.request(area,restored.play,{verb:'resumeCamp',id:'long'});
  second.send(resume);second.send(resume);V.inspect(second.current,true);
  assert.equal(second.current.board.actors.hero.fatigue,0);
  assert.equal(second.current.board.actors.hero.hp,initial.hp);
  assert.equal(second.current.board.actors.hero.moxie,initial.moxie);
  r.act('breakCamp','long');assert(r.board.actors.hero.deep>0);
  r.bridge();r.reopen();assert.equal(r.board.actors.hero.fatigue,1);
  assert.equal(r.board.actors.hero.deep,0);
  r.bridge();assert.equal(r.board.actors.hero.fatigue,1);
  r.act('camp','short');r.act('confirm');assert.equal(r.board.actors.hero.fatigue,1);
  r.act('camp','long');r.act('confirm');r.reopen();
  assert.equal(r.board.actors.hero.fatigue,0);
  assert.equal(r.board.actors.hero.moxie,initial.moxie);
  console.log('PASS imported class, fall mitigation, withdrawal, interrupted rest, two recovery choices, travel expiry exactly once, restore only with matching adventure.');
  const bypass=start(7);bypass.act('group');bypass.bridge();bypass.act('talk','pip');
  assert(!bypass.slot.play.known.ally.includes('safe'));
  bypass.bridge();assert.throws(()=>bypass.act('finish','flour'));bypass.end('crew');
  assert.equal(bypass.board,null);
  console.log('PASS both directions on foot, interrupted crossing, actor-specific tally, alternate ending without combat or victory credit.');
  const win=start(7);win.toMill();win.begin();win.walk({kind:'take'});
  assert.equal(engage(win),'victory');win.walk({kind:'passage',id:'inside'});
  assert.equal(engage(win),'victory');win.walk({kind:'passage',id:'outside'});
  win.leave();win.reopen();assert(win.slot.play.cleared);
  win.bridge();win.end('flour');
  console.log('PASS party reached both rooms, cleared both encounters, returned and reopened the saved outcome. Original adventures still reject the class.');
}
verify().catch(e=>{console.error('FAIL',e.name,e.stack.split('\n').filter(s=>s.includes('production-mill-bell.cjs')).join(' '));process.exitCode=1});
