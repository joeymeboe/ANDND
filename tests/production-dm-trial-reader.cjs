// Compare a live class resource carried back from a public linked map with
// the reader's confirmed skill receipt. Approved derived JSON on stdin only.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {Area:A,AreaPlay:P,AreaStore:V,Characters:C,Square:S,DMTactics:D}=require('../campaign/game-runtime.cjs');
const {open}=require('../campaign/dm-decisions.cjs');
const host=require('../campaign/production-rules.cjs').createRules(C);
const {floodgate}=require('../campaign/autoplay-linked.cjs');
let stage='admission';
try{
  const pack=A.parse(fs.readFileSync(0,'utf8'),65536,8);
  assert.equal(pack.format,'andnd-class-2');
  const draft=C.defaults(pack.id,pack),seed=10804;
  const {digest,...base}=floodgate();
  const area=A.read(A.pack({...base,heroes:{classes:[draft.cls],
    packs:[{id:pack.id,revision:pack.revision,digest:A.hash(A.canonical(pack))}]}}));
  const map=area.encounter.map;
  const play=P.create(area,{play:'d0'.repeat(12),seed,rng:2,partyBuild:draft});
  let board=S.create(map,seed,draft.cls,draft);
  const move=c=>{board=S.step(map,board,c)};
  const send=intent=>move({kind:'tactic',actorId:board.battle.pending?.actorId||board.battle.active,intent});
  const act=action=>send({kind:'act',aim:{action}});
  stage='legal fatigue and return';
  move({kind:'wait'});move({kind:'engage'});
  for(let i=0;i<70&&board.battle;i++){
    if(board.battle.pending)send({kind:'react',accept:true});
    else if(!D.owner(board))send({kind:'auto'});
    else if(board.actors.hero.fatigue)act('withdraw');
    else{
      if(!board.actors.hero.deep)act('dig');
      if(board.battle.units.hero.prone)act('stand');
      act('dodge');act('end');
    }
  }
  assert.equal(board.outcome,'withdrawal');
  assert.equal(board.actors.hero.fatigue,1);
  move({kind:'join'});
  const slot=V.inspect({area,board,play,draft:''},true);
  assert(!V.readerLocked(slot));
  stage='confirmed check';
  const option=P.options(area,play).find(o=>o.verb==='check');
  const control=(p,action)=>P.step(area,p,P.request(area,p,action),board);
  const before=A.canonical(slot);
  const pending=control(play,{verb:'check',id:option.id});
  const done=control(pending,{verb:'confirm'}),roll=done.rolls.at(-1);
  const event=area.events.find(o=>o.id===option.id);
  assert.equal(roll.actor,'hero');
  V.inspect({...slot,play:done},true);
  const ch=open({mode:'story',read:()=>slot,text:'Inspect the room'});
  const {mode,nonce,version,choices}=ch.packet;
  const row=choices.find(r=>r.label===option.label);
  const review=()=>ch.review(JSON.stringify({version,mode,nonce,index:row.index}));
  if(!Object.hasOwn(roll,'second')){
    assert.throws(()=>host.reader(board.actors.hero,event,roll));
    if(row)assert.throws(review,/unavailable/);
    assert.equal(A.canonical(slot),before);
    console.log('PASS exhausted character returned after the public linked encounter. The shared checker and local DM withheld the incompatible skill receipt. Original slot unchanged.');
    console.log('FAIL ordinary AreaPlay used one die after withdrawal and regrouping. Two required. Game owner must carry exhaustion into new reader checks and preserve prior receipts.');
    process.exitCode=1;
  }else{
    const receipt=host.reader(board.actors.hero,event,roll);
    assert.equal(receipt.dice,2);
    assert.equal(receipt.selected,Math.min(roll.value,roll.second));
    const reviewed=P.step(area,play,review().confirm(),board);
    const completed=control(reviewed,{verb:'confirm'});
    assert.deepEqual(completed.rolls,done.rolls);
    assert.deepEqual(completed.known,done.known);
    assert.equal(completed.random,done.random);
    V.inspect({...slot,play:completed},true);
    assert.equal(A.canonical(slot),before);
    console.log('PASS fatigued actor and two-die shared skill check agreed after withdrawal, regrouping, typed review, direct confirmation and reader replay.');
  }
}catch{
  console.error('FAIL linked reader trial during',stage);
  process.exitCode=1;
}
