// An opening can precede its first battle. Exercise both actor views and the
// original reader, a single battlefield and a linked one in temporary vaults.
'use strict';
if(process.argv.includes('--shared')){
  require('./shared-board-authority54.cjs');
}else{
// The following two-class restriction is a legacy format rejection only.
// It cannot establish roster eligibility for an active campaign.
const assert=require('node:assert/strict');
const {Area:A,AreaPlay:P,AreaStore:V,Square:S,Characters:C,createTactics}=require('../campaign/game-runtime.cjs');
const {memory}=require('../campaign/autoplay-linked.cjs');
const prior=require('./production-intro37.cjs').signed('0.39');
const classes=['fighter','wizard'],heroes={classes,packs:[]};
const single={...require('../campaign/square.json'),startLevel:1};
const linked={...require('../campaign/lockhouse-map.json'),startLevel:1};
const opening={
  format:1,campaign:'first-light',area:'dock',revision:1,rules:'5e-2014',title:'First light',
  startLevel:1,entry:'jetty',places:[{id:'jetty',name:'Jetty',text:'A lantern swings overhead.'}],
  clock:null,people:[],items:[],routes:[],facts:[{id:'clue',text:'A gull calls out.',knows:[]}],
  events:[{on:'check',skill:'Perception',id:'listen',at:'jetty',dc:12,label:'Listen',fact:'clue'}]
};
const area=(map,policy=heroes)=>A.read(A.pack({...opening,...(policy?{heroes:policy}:{}),
  ...(map?{encounter:{at:'jetty',label:'Look around',map}}:{})}));
const hero=cls=>({...C.defaults(cls),background:'Scholar',name:cls==='wizard'?'Rowan':'Elara'});
const rows=disk=>[disk.read(0),disk.read(1)];
async function exercise(map,cls){
  const draft=hero(cls),a=area(map),disk=memory();
  let vault=V.open(disk);
  const fresh=V.fresh(a,draft);
  vault.commit(V.add(vault.data,fresh));
  draft.name='Edited later';
  function cold(){
    const before=vault.current;
    vault=V.open(disk);
    assert.equal(vault.recovered,false);
    assert.deepEqual(vault.current,before);
    V.inspect(vault.current,true);
    return vault.current;
  }
  const send=action=>vault.send(P.request(a,vault.current.play,action));
  const s=cold().play,view=P.view(a,s);
  assert.equal(view.actor,hero(cls).name);
  assert.equal(view.other,'Nell');
  assert.equal(P.character(a,'ally',s).name,view.other);
  assert.equal(C.skill(C.intro(cls),'Perception'),cls==='wizard'?4:3);
  send({verb:'check',id:'listen'});
  assert.match(cold().play.pending.label,/Perception \+1 vs DC 12/);
  send({verb:'confirm'});
  assert.equal(cold().play.rolls[0].add,1);
  send({verb:'switch'});
  send({verb:'check',id:'listen'});
  send({verb:'confirm'});
  assert.equal(cold().play.rolls[1].add,cls==='wizard'?3:4);
  send({verb:'switch'});
  if(map){
    const b=S.create(map,s.seed,cls,s.partyBuild);
    for(const id of ['hero','ally']){
      const expected=P.character(a,id,s);
      assert.deepEqual(b.actors[id],{...expected,potions:0,dead:false});
      assert.equal(expected.level,1);
    }
    vault.commit(V.update(vault.data,{...vault.current,board:b},'board'));
    const next=V.advanceBoard(cold(),S.step(map,b,{kind:'engage'}));
    vault.commit(V.update(vault.data,next,'board'));
    const fight=cold();
    assert.equal(fight.board.battle.units.hero.profile.level,1);
    assert.equal(fight.board.battle.units.hero.name,view.actor);
    const wrong=A.copy(fight);
    wrong.play.partyBuild.name='Wrong traveler';
    assert.throws(()=>V.inspect(wrong,true));
    const tampered=A.copy(fight);
    tampered.board.actors.hero.hp++;
    assert.throws(()=>V.inspect(tampered,true));
    assert.throws(()=>V.inspect({...fight,board:S.create(map,s.seed,cls)},true));
  }
  const slot=cold(),file=await V.backup(slot);
  assert.deepEqual(await V.restore(file,undefined,[a]),slot);
  await assert.rejects(V.restore(file,undefined,[area(map,null)]));
  const branch=V.fork(slot);
  assert.deepEqual(branch.play.partyBuild,slot.play.partyBuild);
  assert.notEqual(branch.play.play,s.play);
  assert.deepEqual(branch.board,slot.board);
}
// Timing varies by table. Here all triggers come from the authored adventure.
// https://www.reddit.com/r/dndnext/comments/nmrs5i/
// https://www.reddit.com/r/dndnext/comments/uug6z6/
function progression(map,milestones=['one','two']){
  const facts=['one','two'].map(id=>({id,text:'Sign '+id,knows:[]}));
  const events=facts.map(f=>({id:'read-'+f.id,on:'inspect',label:'Read '+f.id,at:'jetty',fact:f.id}));
  return A.read(A.pack({...opening,facts,events,heroes:{...heroes,milestones},
    ...(map?{encounter:{at:'jetty',label:'Look around',map}}:{})}));
}
async function promote(map,cls){
  const a=progression(map),d=cls?hero(cls):undefined,disk=memory();
  let v=V.open(disk);
  v.commit(V.add(v.data,V.fresh(a,d)));
  const send=action=>v.send(P.request(a,v.current.play,action));
  const offered=()=>P.options(a,v.current.play).find(o=>o.verb==='milestone');
  const open=()=>v.commit(V.update(v.data,{...v.current,board:V.startBoard(v.current)}));
  function reopen(){
    const b=v.current;
    v=V.open(disk);assert.deepEqual(v.current,b);
    V.inspect(v.current,true);
  }
  const first={verb:'milestone',id:'level-2'},second={verb:'milestone',id:'level-3'};
  assert.throws(()=>send(first));
  if(map===single)open();
  // Discovery out of order, then sharing with the party. A private fact
  // cannot silently grant knowledge or advancement to an absent traveler.
  send({verb:'inspect',id:'read-two'});send({verb:'report',fact:'two'});
  assert(!offered());
  send({verb:'inspect',id:'read-one'});assert(!offered());
  send({verb:'report',fact:'one'});assert.equal(offered().id,first.id);
  assert.throws(()=>send(second));
  send(first);reopen();send({verb:'cancel'});
  assert.equal(P.view(a,v.current.play).level,1);
  send(first);
  const confirm=P.request(a,v.current.play,{verb:'confirm'});
  v.send(confirm);reopen();
  const gen=v.revision;
  v.send(confirm);assert.equal(v.revision,gen);
  assert.equal(v.current.play.level,2);
  if(map===linked){
    assert.equal(v.current.board,null);
    open();
  }
  if(map){
    const slot=v.current;
    assert.equal(slot.board.actors.hero.level,2);
    const move=S.step(map,slot.board,{kind:'select',actorId:'ally'});
    v.commit(V.update(v.data,V.advanceBoard(slot,move)));
    assert.throws(()=>S.step(map,move,{kind:'milestone',at:move.revision,turn:1,level:3}));
    const forged=S.replayStep(map,move,{kind:'milestone',at:move.revision,turn:1,level:3});
    assert.throws(()=>V.advanceBoard(v.current,forged));
    assert.throws(()=>V.inspect({...v.current,board:forged},true));
  }
  send({verb:'switch'});
  assert.equal(offered().id,second.id);
  send(second);reopen();
  const before=v.current;
  const failed=V.open({read:disk.read,write:()=>false});
  const next=P.request(a,before.play,{verb:'confirm'});
  assert.throws(()=>failed.send(next));reopen();
  assert.deepEqual(v.current,before);
  v.send(next);reopen();
  const b=v.current;
  assert(!offered());assert.equal(P.view(a,b.play).level,3);
  assert.throws(()=>send(second));
  for(const id of ['hero','ally']){
    const actor=P.character(a,id,b.play);
    assert.equal(actor.level,3);
    if(map)assert.deepEqual(b.board.actors[id],{...actor,potions:0,dead:false});
  }
  if(map){
    const state=S.step(map,b.board,{kind:'engage'});
    assert.equal(state.battle.units.hero.profile.level,3);
    v.commit(V.update(v.data,V.advanceBoard(b,state),'board'));reopen();
    const wrong=A.copy(v.current);
    wrong.play.history.at(-1).milestone.at=0;
    assert.throws(()=>V.inspect(wrong,true));
  }
  const raw=await V.backup(v.current);
  assert.deepEqual(await V.restore(raw,undefined,[a]),v.current);
  assert.equal(V.fork(v.current).play.level,3);
  if(map===single&&cls==='fighter'){
    const damaged=rows(disk).map(raw=>{
      const o=JSON.parse(raw);
      o.payload.slots[0].play.known.ally=[];
      o.checksum=A.hash(JSON.stringify([o.generation,o.previous,o.payload]));
      return JSON.stringify(o);
    });
    assert.throws(()=>V.open({read:i=>damaged[i]}),/No readable save/);
  }
}
function survivor(){
  const a=progression(single),disk=memory(),v=V.open(disk);
  let slot=V.fresh(a,hero('fighter'));
  slot.play=P.create(a,{play:slot.play.play,seed:2,rng:2,partyBuild:slot.play.partyBuild});
  slot.board=V.startBoard(slot);
  const step=command=>slot=V.advanceBoard(slot,S.step(single,slot.board,command));
  step({kind:'engage'});
  // Use legal choices until the survivor can retreat, never inject damage.
  for(let i=0;i<35&&slot.board.battle;i++){
    const s=slot.board,b=s.battle,actorId=createTactics(S.map(single).adapter(s)).owner(b);
    const intent=b.pending?.kind==='tie'?{kind:'tie',target:'hero'}:
      b.pending?{kind:'react',accept:false}:
      b.active==='guardian'||!b.units[b.active].hp?{kind:'auto'}:
      {kind:'act',aim:{action:s.actors.ally.dead?'withdraw':'end'}};
    step({kind:'tactic',actorId,intent,revision:s.revision});
  }
  assert(slot.play.lostAlly);
  assert.equal(slot.board.outcome,'withdrawal');
  v.commit(V.add(v.data,slot));
  const send=action=>v.send(P.request(a,v.current.play,action));
  send({verb:'inspect',id:'read-one'});
  send({verb:'milestone',id:'level-2'});
  send({verb:'confirm'});
  const b=V.open(disk).current;
  assert.deepEqual(b,v.current);
  assert.deepEqual(b.play.history.at(-1).audience,['hero']);
  assert.equal(b.board.actors.hero.level,2);
  assert.equal(b.board.actors.ally.level,1);
  assert.equal(b.board.actors.ally.dead,true);
}
async function main(){
  for(const map of [null,single,linked])for(const cls of classes)await exercise(map,cls);
  const d=hero('wizard'),restricted=area(single,{classes:['fighter'],packs:[]});
  assert(!P.canBuild(restricted,d));
  assert.throws(()=>V.fresh(restricted,d));
  assert.throws(()=>area(single,{classes:['pugilist'],packs:[]}));
  assert.throws(()=>area(single,{classes,packs:[{id:'test',revision:1,digest:'1'.repeat(64)}]}));
  assert.throws(()=>area({...single,startLevel:5}));
  for(const invalid of [{...d,custom:null},{...d,custom:require('../examples/lantern-player.json')},
    {...d,level:5},{...d,hp:900},{...d,cls:'pugilist'}]){
    assert(!P.canBuild(area(single),invalid));
    assert.throws(()=>S.create(single,8,invalid.cls,invalid));
  }
  console.log('PASS level 1 fighter and wizard, separate skill rolls, single and linked combat, cold reopens, forks, backups, opt-outs and tamper refusals.');
  const original=area(single,null),disk=memory(),old=prior.AreaStore.open(disk);
  assert(!P.canBuild(original,d));
  const preset=prior.AreaStore.fresh(original);
  preset.board=prior.Square.create(single,preset.play.seed,'wizard');
  old.commit(prior.AreaStore.add(old.data,preset,'board'));
  const current=V.open(disk);
  assert.deepEqual(current.current,preset);
  assert.deepEqual(S.create(single,preset.play.seed,'wizard'),preset.board);
  current.commit(V.add(current.data,V.fresh(area(single),d)));
  const bytes=rows(disk);
  assert.throws(()=>prior.AreaStore.open(disk),error=>error.newer===true);
  assert.deepEqual(rows(disk),bytes);
  assert.deepEqual(V.open(disk).data.slots[0],preset);
  console.log('PASS signed 0.39 preset and vault unchanged. Older reader refuses the newly opted-in area before recovery writes.');
  for(const wrong of [[],['absent'],['one','one'],['one','two','clue'],null,'one'])
    assert.throws(()=>progression(single,wrong));
  for(const map of [null,single,linked])for(const cls of [null,...classes])await promote(map,cls);
  survivor();
  console.log('PASS single-map survivor advances alone and damaged witness records fail cold validation.');
  console.log('PASS nine level 1 → 2 → 3 journeys. Discovery and reporting, cancellation, failed writes, duplicate confirmation, restored combat, backups, transfer boundaries and forged advancements.');
}
main().catch(error=>{console.error(error);process.exitCode=1});
}
